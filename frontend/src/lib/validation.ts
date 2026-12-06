export interface LeadFormValues {
  name: string;
  email: string;
  message: string;
}

export type LeadFormField = keyof LeadFormValues;

export type LeadFormErrorCode =
  | "nameRequired"
  | "nameTooLong"
  | "emailRequired"
  | "emailInvalid"
  | "emailTooLong"
  | "messageTooLong";

export type LeadFormErrors = Partial<Record<LeadFormField, LeadFormErrorCode>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_MAX = 100;
const EMAIL_MAX = 254;
const MESSAGE_MAX = 2000;

export function validateLeadForm(values: LeadFormValues): LeadFormErrors {
  const errors: LeadFormErrors = {};

  const name = values.name.trim();
  if (name.length === 0) {
    errors.name = "nameRequired";
  } else if (name.length > NAME_MAX) {
    errors.name = "nameTooLong";
  }

  const email = values.email.trim().toLowerCase();
  if (email.length === 0) {
    errors.email = "emailRequired";
  } else if (email.length > EMAIL_MAX) {
    errors.email = "emailTooLong";
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "emailInvalid";
  }

  if (values.message.trim().length > MESSAGE_MAX) {
    errors.message = "messageTooLong";
  }

  return errors;
}

export function normalizeLeadForm(values: LeadFormValues): LeadFormValues {
  return {
    name: values.name.trim(),
    email: values.email.trim().toLowerCase(),
    message: values.message.trim(),
  };
}
