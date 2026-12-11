export interface FormLinkSet {
  directUrl: string | null;
  embedUrl: string | null;
}

/**
 * Builds a prefilled Google Form URL and optional embedded URL using the participant's
 * pseudonymous reference code. Returns null links if the administrator has not yet
 * configured a valid Google Form URL.
 */
export function buildGoogleFormLinks(
  googleFormUrl: string,
  participantCodeEntryId: string,
  participantCode: string,
  allowEmbed: boolean
): FormLinkSet {
  const trimmed = googleFormUrl.trim();
  if (!trimmed) {
    return { directUrl: null, embedUrl: null };
  }

  let parsedDirect: URL;
  try {
    parsedDirect = new URL(trimmed);
  } catch {
    return { directUrl: null, embedUrl: null };
  }

  if (parsedDirect.protocol !== 'https:' && parsedDirect.protocol !== 'http:') {
    return { directUrl: null, embedUrl: null };
  }

  const entryId = participantCodeEntryId.trim();
  if (entryId && /^entry\.\d+$/.test(entryId)) {
    parsedDirect.searchParams.set('usp', 'pp_url');
    parsedDirect.searchParams.set(entryId, participantCode);
  }

  let embedUrl: string | null = null;
  if (allowEmbed) {
    const parsedEmbed = new URL(parsedDirect.toString());
    parsedEmbed.searchParams.set('embedded', 'true');
    embedUrl = parsedEmbed.toString();
  }

  return {
    directUrl: parsedDirect.toString(),
    embedUrl
  };
}
