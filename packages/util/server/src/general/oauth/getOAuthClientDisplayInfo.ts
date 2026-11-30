import { errors, type Provider } from "oidc-provider";

const formatRedirectTarget = (redirectUri: unknown) => {
  if (typeof redirectUri !== "string") return null;

  const url = URL.parse(redirectUri);
  if (!url) return null;

  if (url.protocol === "http:" || url.protocol === "https:") return url.host;

  return `${url.protocol}//${url.host}`;
};

const findClient = async (provider: Provider, clientId: string) => {
  try {
    return await provider.Client.find(clientId);
  } catch (e) {
    if (e instanceof errors.OIDCProviderError) return undefined;
    throw e;
  }
};

export const getOAuthClientDisplayInfo = async (
  provider: Provider,
  clientId: string,
  redirectUri: unknown,
) => {
  const client = await findClient(provider, clientId);
  if (!client) return undefined;

  const clientIdUrl = URL.parse(clientId);
  const isMetadataDocumentClient = clientIdUrl?.protocol === "https:";

  return {
    clientId,
    clientName: client.clientName || null,
    clientUri: client.clientUri || null,
    clientHost:
      isMetadataDocumentClient && clientIdUrl ? clientIdUrl.host : null,
    redirectTarget: formatRedirectTarget(redirectUri),
  };
};
