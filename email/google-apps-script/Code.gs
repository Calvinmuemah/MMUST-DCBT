/**
 * MMUST DCBT Research Portal — Google Apps Script Integration
 *
 * Monitors all 4 Google Forms owned by the research Google account and sends
 * HMAC-SHA256 signed server-to-server notifications to the MMUST DCBT backend.
 *
 * SECURITY & PRIVACY:
 * - Never transmits or logs questionnaire answers.
 * - Extracts only: questionnaireNumber, participantCode, googleResponseId, submittedAt.
 * - Stores secrets and Form IDs in Apps Script ScriptProperties (never hardcoded).
 */

var MAX_IMMEDIATE_RETRIES = 3;
var RETRY_QUEUE_KEY = 'PENDING_WEBHOOK_RETRY_QUEUE';

/**
 * Run this once after configuring Script Properties to verify values.
 * Configure in Apps Script Editor -> Project Settings -> Script Properties:
 *   WEBHOOK_URL                  e.g. https://mustdisability.com/api/integrations/google-forms/submission
 *   WEBHOOK_SECRET               Must match GOOGLE_WEBHOOK_SECRET in backend .env
 *   PARTICIPANT_CODE_QUESTION    Exact question title in all 4 forms (default: Participant Reference Code)
 *   FORM_ID_1                    Google Form ID for Questionnaire 1
 *   FORM_ID_2                    Google Form ID for Questionnaire 2
 *   FORM_ID_3                    Google Form ID for Questionnaire 3
 *   FORM_ID_4                    Google Form ID for Questionnaire 4
 */
function getConfig_() {
  var props = PropertiesService.getScriptProperties();
  var webhookUrl = props.getProperty('WEBHOOK_URL') || '';
  var webhookSecret = props.getProperty('WEBHOOK_SECRET') || '';
  var codeQuestion = props.getProperty('PARTICIPANT_CODE_QUESTION') || 'Participant Reference Code';

  var formMap = {};
  for (var i = 1; i <= 4; i++) {
    var formId = (props.getProperty('FORM_ID_' + i) || '').trim();
    if (formId) {
      formMap[formId] = i;
    }
  }

  return {
    webhookUrl: webhookUrl.trim(),
    webhookSecret: webhookSecret.trim(),
    codeQuestion: codeQuestion.trim(),
    formMap: formMap
  };
}

/**
 * Install onFormSubmit triggers for all configured Google Forms (1..4)
 * plus a 5-minute retry trigger for transient network failures.
 * Removes any previous triggers managed by this script first to avoid duplicates.
 */
function installFormTriggers() {
  var cfg = getConfig_();
  if (!cfg.webhookUrl || !cfg.webhookSecret) {
    throw new Error('Set WEBHOOK_URL and WEBHOOK_SECRET in Script Properties before installing triggers.');
  }

  var existingTriggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existingTriggers.length; i++) {
    var fnName = existingTriggers[i].getHandlerFunction();
    if (fnName === 'onFormSubmit' || fnName === 'retryFailedWebhooks') {
      ScriptApp.deleteTrigger(existingTriggers[i]);
    }
  }

  var formIds = Object.keys(cfg.formMap);
  if (formIds.length === 0) {
    throw new Error('Configure at least one FORM_ID_1..FORM_ID_4 in Script Properties.');
  }

  for (var j = 0; j < formIds.length; j++) {
    var formId = formIds[j];
    var form = FormApp.openById(formId);
    ScriptApp.newTrigger('onFormSubmit')
      .forForm(form)
      .onFormSubmit()
      .create();
    Logger.log('Installed onFormSubmit trigger for Questionnaire ' + cfg.formMap[formId] + ' (Form ID: ' + formId + ')');
  }

  ScriptApp.newTrigger('retryFailedWebhooks')
    .timeBased()
    .everyMinutes(5)
    .create();

  Logger.log('Trigger installation complete.');
}

/**
 * Trigger handler invoked automatically by Google Forms when a participant submits a form.
 */
function onFormSubmit(e) {
  if (!e || !e.source || !e.response) {
    Logger.log('ERROR: onFormSubmit called without valid FormSubmitEvent');
    return;
  }

  var cfg = getConfig_();
  var formId = e.source.getId();
  var questionnaireNumber = cfg.formMap[formId];

  if (!questionnaireNumber) {
    Logger.log('ERROR: Unmapped Google Form ID received submission: ' + formId);
    return;
  }

  var participantCode = extractParticipantCode_(e.response, cfg.codeQuestion);
  if (!participantCode) {
    Logger.log(
      'ERROR: Missing participant reference code on Questionnaire ' +
        questionnaireNumber +
        ' (Response ID: ' +
        e.response.getId() +
        ')'
    );
    return;
  }

  var payload = {
    questionnaireNumber: questionnaireNumber,
    participantCode: participantCode,
    googleResponseId: e.response.getId(),
    submittedAt: e.response.getTimestamp().toISOString()
  };

  var sent = sendSignedWebhookWithRetries_(cfg, payload);
  if (!sent) {
    enqueueRetry_(payload);
  }
}

/**
 * Extracts only the Participant Reference Code item response.
 * Other questionnaire answers are never accessed or logged.
 */
function extractParticipantCode_(formResponse, expectedTitle) {
  var itemResponses = formResponse.getItemResponses();
  var targetLower = expectedTitle.toLowerCase();

  for (var i = 0; i < itemResponses.length; i++) {
    var itemResponse = itemResponses[i];
    var title = (itemResponse.getItem().getTitle() || '').trim();
    if (title.toLowerCase() === targetLower) {
      var val = itemResponse.getResponse();
      return typeof val === 'string' ? val.trim().toUpperCase() : '';
    }
  }
  return '';
}

function computeHmacSignatureHex_(secret, timestampStr, rawBody) {
  var signatureBytes = Utilities.computeHmacSha256Signature(
    timestampStr + '.' + rawBody,
    secret
  );
  var hex = '';
  for (var i = 0; i < signatureBytes.length; i++) {
    var byteVal = (signatureBytes[i] + 256) % 256;
    var hexByte = byteVal.toString(16);
    if (hexByte.length === 1) {
      hexByte = '0' + hexByte;
    }
    hex += hexByte;
  }
  return 'sha256=' + hex;
}

function sendSignedWebhookWithRetries_(cfg, payload) {
  var rawBody = JSON.stringify(payload);

  for (var attempt = 1; attempt <= MAX_IMMEDIATE_RETRIES; attempt++) {
    try {
      var timestampStr = String(Date.now());
      var signature = computeHmacSignatureHex_(cfg.webhookSecret, timestampStr, rawBody);

      var response = UrlFetchApp.fetch(cfg.webhookUrl, {
        method: 'post',
        contentType: 'application/json',
        payload: rawBody,
        muteHttpExceptions: true,
        headers: {
          'X-Webhook-Timestamp': timestampStr,
          'X-Webhook-Signature': signature
        }
      });

      var code = response.getResponseCode();
      if (code >= 200 && code < 300) {
        Logger.log(
          'SUCCESS: Q' +
            payload.questionnaireNumber +
            ' verified for ' +
            payload.participantCode +
            ' (HTTP ' +
            code +
            ')'
        );
        return true;
      }

      // 4xx client/business errors (e.g. sequence violation, unknown code) should not be infinitely retried
      if (code >= 400 && code < 500 && code !== 429) {
        Logger.log(
          'REJECTED (HTTP ' +
            code +
            ') for Q' +
            payload.questionnaireNumber +
            ' / ' +
            payload.participantCode +
            ': ' +
            response.getContentText()
        );
        return true;
      }

      Logger.log(
        'TRANSIENT ERROR (HTTP ' +
          code +
          ') on attempt ' +
          attempt +
          ' for Q' +
          payload.questionnaireNumber +
          ' / ' +
          payload.participantCode
      );
    } catch (err) {
      Logger.log(
        'NETWORK ERROR on attempt ' +
          attempt +
          ' for Q' +
          payload.questionnaireNumber +
          ': ' +
          String(err)
      );
    }

    if (attempt < MAX_IMMEDIATE_RETRIES) {
      Utilities.sleep(attempt * 1500);
    }
  }

  return false;
}

function enqueueRetry_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var props = PropertiesService.getScriptProperties();
    var raw = props.getProperty(RETRY_QUEUE_KEY);
    var queue = raw ? JSON.parse(raw) : [];
    queue.push({ payload: payload, queuedAt: new Date().toISOString(), retries: 0 });
    // Cap queue to prevent ScriptProperties quota overflow
    if (queue.length > 200) {
      queue = queue.slice(queue.length - 200);
    }
    props.setProperty(RETRY_QUEUE_KEY, JSON.stringify(queue));
    Logger.log('QUEUED FOR RETRY: Q' + payload.questionnaireNumber + ' / ' + payload.participantCode);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Time-driven trigger (every 5 minutes) that safely retries failed webhook deliveries.
 */
function retryFailedWebhooks() {
  var cfg = getConfig_();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    return;
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var raw = props.getProperty(RETRY_QUEUE_KEY);
    if (!raw) return;

    var queue = JSON.parse(raw);
    if (!Array.isArray(queue) || queue.length === 0) return;

    var remaining = [];
    for (var i = 0; i < queue.length; i++) {
      var item = queue[i];
      var ok = sendSignedWebhookWithRetries_(cfg, item.payload);
      if (!ok && item.retries < 12) {
        item.retries += 1;
        remaining.push(item);
      }
    }

    props.setProperty(RETRY_QUEUE_KEY, JSON.stringify(remaining));
  } finally {
    lock.releaseLock();
  }
}

/**
 * Manual diagnostic helper (run from Apps Script editor) to verify webhook connectivity
 * using a synthetic test participant code before launching data collection.
 */
function testWebhookConnection() {
  var cfg = getConfig_();
  var testPayload = {
    questionnaireNumber: 1,
    participantCode: 'MMUST-TEST00',
    googleResponseId: 'manual-test-' + Date.now(),
    submittedAt: new Date().toISOString()
  };
  sendSignedWebhookWithRetries_(cfg, testPayload);
}
