export const PRIVACY_CHOICES_EVENT = "avenroo:open-privacy-choices";

export const openPrivacyChoices = () => {
  window.dispatchEvent(new Event(PRIVACY_CHOICES_EVENT));
};
