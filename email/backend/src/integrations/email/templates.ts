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

You are invited to take part in a research study at {{research_institution}}. The study uses four questionnaires. Taking part is voluntary. Please read the study information and consent page before deciding whether to participate.

To begin, open the participant portal:
{{invitation_link}}

When asked, enter the same email address where you received this invitation. If you choose to participate, the portal will guide you through the questionnaires in order. After submitting each one, return to the portal to continue when the next questionnaire is unlocked. Your progress is saved as submissions are verified.

Your Participant Reference Code is {{participant_code}}. Keep it available for the questionnaires and enter it as shown.

If you have questions about the study, contact the research team at {{research_contact_email}}.

Kind regards,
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

  const safeLink = escapeHtml(vars.invitationLink);
  const linkedText = escapeHtml(text).split(safeLink).join(`<a href="${safeLink}">${safeLink}</a>`);
  const escapedBodyParagraphs = linkedText
    .split(/\n\n+/)
    .map((p) => `<p>${p.replace(/\n/g, '<br/>')}</p>`)
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body>${escapedBodyParagraphs}</body>
</html>`;

  return { subject, text, html };
}
