const localPartPattern = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i;
const domainLabelPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

// Accept one mailbox without display names or address-list syntax.
export const isMailAddress = (value) => {
  if (typeof value !== "string" || value.length > 254) return false;

  const parts = value.split("@");
  if (parts.length !== 2) return false;

  const [localPart, domain] = parts;
  const labels = domain.split(".");
  return localPart.length <= 64 && localPartPattern.test(localPart) &&
    labels.length >= 2 && labels.every((label) => domainLabelPattern.test(label));
};
