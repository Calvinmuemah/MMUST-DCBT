export interface InvitationTemplateVariables {
  fullName: string;
  participantCode: string;
  invitationLink: string;
  school: string;
  programme: string;
  researchContactEmail: string;
  researchInstitution: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const DEFAULT_INVITATION_TEMPLATE = `Dear {{full_name}},

You are invited to participate in the MMUST DCBT research questionnaire process at {{research_institution}}.

Open the portal link below and enter the email address where you received this invitation:
{{invitation_link}}

Your Participant Reference Code: {{participant_code}}

You will be guided through four questionnaires in sequence. Your progress is saved automatically after each verified submission so you can pause and return using your email address if needed.

If you have questions, please contact the research team at {{research_contact_email}}.

Thank you,
MMUST DCBT Research Team`;

export function renderInvitationEmail(
  subjectTemplate: string,
  bodyTemplate: string,
  vars: InvitationTemplateVariables
): { subject: string; text: string; html: string } {
  const applyPlain = (tpl: string): string =>
    tpl
      .replace(/\{\{full_name\}\}/g, vars.fullName)
      .replace(/\{\{participant_code\}\}/g, vars.participantCode)
      .replace(/\{\{invitation_link\}\}/g, vars.invitationLink)
      .replace(/\{\{school\}\}/g, vars.school)
      .replace(/\{\{programme\}\}/g, vars.programme)
      .replace(/\{\{research_contact_email\}\}/g, vars.researchContactEmail)
      .replace(/\{\{research_institution\}\}/g, vars.researchInstitution);

  const subject = applyPlain(subjectTemplate);
  const text = applyPlain(bodyTemplate);

  const escapedBodyParagraphs = escapeHtml(text)
    .split(/\n\n+/)
    .map((p) => `<p style="margin:0 0 14px 0; line-height:1.6;">${p.replace(/\n/g, '<br/>')}</p>`)
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0; padding:24px; background-color:#f4f7f5; font-family:Arial, Helvetica, sans-serif; color:#1e293b;">
  <div style="max-width:600px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden;">
    <div style="background:#166534; color:#ffffff; padding:20px 24px;">
      <h1 style="margin:0; font-size:18px; font-weight:600;">MMUST DCBT Research Portal</h1>
      <p style="margin:4px 0 0 0; font-size:13px; opacity:0.9;">${escapeHtml(vars.researchInstitution)}</p>
    </div>
    <div style="padding:24px; font-size:15px;">
      ${escapedBodyParagraphs}
      <div style="margin:22px 0; text-align:center;">
        <a href="${escapeHtml(vars.invitationLink)}" style="display:inline-block; background:#15803d; color:#ffffff; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600; font-size:15px;">
          Open Your Questionnaire Portal
        </a>
      </div>
      <p style="font-size:13px; color:#475569; margin:16px 0 0 0; padding-top:14px; border-top:1px solid #e2e8f0;">
        Participant Reference Code: <strong>${escapeHtml(vars.participantCode)}</strong>
      </p>
    </div>
  </div>
</body>
</html>`;

  return { subject, text, html };
}
