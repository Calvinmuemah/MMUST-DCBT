# Google Forms & Google Apps Script Integration Guide

This guide explains how to connect the four existing Google Forms (owned by the same Google account) to the **MOST DCBT Research Portal** backend so each form submission is verified server-to-server before unlocking the next questionnaire.

---

## 1. Prepare All Four Google Forms

Perform these steps on **each** of the 4 Google Forms (1 through 4):

1. Open the Google Form in edit mode (`https://docs.google.com/forms/d/<FORM_ID>/edit`).
2. Add a **Required** Short Answer question titled **exactly**:
   ```
   Participant Reference Code
   ```
   *(Place it as the first question so participants see it immediately and prefilled URLs populate it cleanly.)*
3. Add response validation if desired: Regular expression -> Matches -> `^MOST-[A-Z0-9]{6}$`.
4. **Obtain the Prefill Entry ID** for each form:
   - Click the three dots (`⋮`) in the top-right of the Google Form editor -> **Get pre-filled link**.
   - Enter `MOST-SAMPLE` into the `Participant Reference Code` question and click **Get link** -> **Copy link**.
   - Inspect the copied URL; find the query parameter `entry.123456789=MOST-SAMPLE`.
   - Record `entry.123456789` for that questionnaire.
5. **Obtain the Respondent URL & Form ID**:
   - **Form ID**: From the edit URL `https://docs.google.com/forms/d/<FORM_ID>/edit`, copy `<FORM_ID>`.
   - **Respondent URL**: Click **Send** -> Link icon (`🔗`) -> Copy the `https://docs.google.com/forms/d/e/.../viewform` URL.
6. In the portal's **Admin -> Questionnaires** page, enter for each of the 4 questionnaires:
   - Title (configure Questionnaire 3 and Questionnaire 4 titles as approved)
   - Google Form ID
   - Google Form Respondent URL
   - Prefill Entry ID (`entry.xxxxxxxxx`)
   - Reference Code Question Title (`Participant Reference Code`)
   - Click **Save Changes** and **Test URL**.

---

## 2. Create the Standalone Google Apps Script Project

Using the **same Google account** that owns all four Google Forms:

1. Go to [https://script.google.com](https://script.google.com) and click **New project**.
2. Name the project `MOST DCBT Portal Webhook`.
3. Replace `Code.gs` contents with [`Code.gs`](./Code.gs).
4. Enable `appsscript.json` visibility under **Project Settings -> Show "appsscript.json" manifest file in editor**, and replace its contents with [`appsscript.json`](./appsscript.json).

---

## 3. Configure Script Properties

In **Project Settings -> Script Properties**, add the following properties:

| Property Name | Value |
|---|---|
| `WEBHOOK_URL` | `https://mustdisability.com/api/integrations/google-forms/submission` |
| `WEBHOOK_SECRET` | Exact value of `GOOGLE_WEBHOOK_SECRET` from your server `.env` |
| `PARTICIPANT_CODE_QUESTION` | `Participant Reference Code` |
| `FORM_ID_1` | Google Form ID for Questionnaire 1 |
| `FORM_ID_2` | Google Form ID for Questionnaire 2 |
| `FORM_ID_3` | Google Form ID for Questionnaire 3 |
| `FORM_ID_4` | Google Form ID for Questionnaire 4 |

---

## 4. Install Form Submission Triggers

1. Open `Code.gs` in the Apps Script editor.
2. In the top toolbar, select function **`installFormTriggers`** and click **Run**.
3. Authorize the requested Google permissions (`Forms`, `External Requests`, `Manage Triggers`) when prompted.
4. Open **Triggers** (clock icon on the left sidebar) and verify:
   - Four `onFormSubmit` triggers exist (one per Form ID 1–4).
   - One `retryFailedWebhooks` time-driven trigger (every 5 minutes) exists.

---

## 5. End-to-End Testing Instructions (All 4 Forms)

Before inviting any real students:

1. Import **one synthetic test participant** in Admin -> Participants (e.g., `TEST-001`, `Synthetic Test Student`, `your-test-email@example.com`). Note their generated `participant_code` (e.g., `MOST-XXXXXX`).
2. Send an invitation email to that test address (or create a test campaign for that test record) and open the unique `/participant/<token>` link.
3. Read and accept the consent screen to reach Questionnaire 1.
4. Verify that Questionnaire 1 displays the synthetic `MOST-XXXXXX` reference code and pre-fills the Google Form.
5. **Submit Form 1** on Google Forms.
   - Check Apps Script **Executions** log: verify `SUCCESS: Q1 verified for MOST-XXXXXX (HTTP 201)`.
   - Verify the portal automatically (within ~8 seconds, or on clicking **Check submission status**) unlocks Questionnaire 2 and updates progress to 25%.
6. **Attempt out-of-order protection**: Submit Form 3 directly using the same `MOST-XXXXXX` code before Form 2 is completed.
   - Verify Apps Script logs `REJECTED (HTTP 409)` (`SEQUENCE_VIOLATION`) and Questionnaire 3 remains locked.
7. **Submit Form 2, Form 3, and Form 4** in sequence.
   - Verify progress advances 50% -> 75% -> 100% and displays the completion confirmation screen.
8. Verify in Admin -> Reports that counts incremented accurately and no questionnaire answers were transmitted or stored in PostgreSQL.
9. Remove or deactivate the synthetic test record before launching real data collection.
