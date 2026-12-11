# Google Account & Forms Setup Checklist

Complete every item before inviting real research participants:

- [ ] **Single Google Account Ownership**: Confirm all four Google Forms (Questionnaires 1–4) are owned by the same authorized research Google account.
- [ ] **Required Reference Code Question**: Add a required Short Answer question titled `Participant Reference Code` to each of the 4 Google Forms.
- [ ] **Collect Form IDs & Respondent URLs**: Copy each form's edit Form ID and respondent `viewform` URL into **Admin -> Questionnaires**.
- [ ] **Collect Prefill Entry IDs**: Use Google Forms "Get pre-filled link" to find each form's `entry.xxxxxxxxx` ID and save it in **Admin -> Questionnaires**.
- [ ] **Configure Questionnaire Titles**: Confirm titles for Questionnaire 1 (`Baseline Questionnaire`), Questionnaire 2 (`Anxiety and Depression Questionnaire`), Questionnaire 3, and Questionnaire 4.
- [ ] **Form Access Settings**: Ensure forms do not require unrelated Google Workspace organization login if students use personal Gmail/non-Google emails on their phones, and disable "Limit to 1 response" if participants are not signing into Google (uniqueness is enforced by `participant_code` + backend unique constraints).
- [ ] **Apps Script Project Created**: Paste `google-apps-script/Code.gs` and `appsscript.json` into Google Apps Script under the owning Google account.
- [ ] **Script Properties Configured**: Set `WEBHOOK_URL`, `WEBHOOK_SECRET` (matching backend `GOOGLE_WEBHOOK_SECRET`), `PARTICIPANT_CODE_QUESTION`, and `FORM_ID_1..4`.
- [ ] **Triggers Installed**: Run `installFormTriggers()` and confirm 4 `onFormSubmit` triggers + 1 `retryFailedWebhooks` trigger.
- [ ] **Real End-to-End Test Completed**: Submit synthetic test responses through all 4 live Google Forms and confirm 25% -> 50% -> 75% -> 100% progression and out-of-order rejection (`409 SEQUENCE_VIOLATION`).
