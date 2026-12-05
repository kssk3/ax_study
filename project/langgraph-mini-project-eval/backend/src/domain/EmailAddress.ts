import { DomainError } from "./DomainError.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const dotAtom = /^[a-z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+\/=?^_`{|}~-]+)*$/iu;
const dnsLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/iu;
const dnsSuffix = /^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/iu;

/** Value object: a syntactically valid, normalized email address. */
export class EmailAddress {
  private constructor(readonly value: string) {}

  static create(raw: string): EmailAddress {
    const normalized = raw.trim().toLowerCase();
    if (!EmailAddress.isValid(normalized)) {
      throw new DomainError(`Invalid email address: "${raw}"`);
    }
    return new EmailAddress(normalized);
  }

  static isValid(raw: string): boolean {
    return EMAIL_PATTERN.test(raw.trim());
  }

  static isValidMeetingAddress(raw: string): boolean {
    const address = raw.trim();
    if (!EmailAddress.isValid(address)) return false;
    const [local, domain] = address.split("@");
    if (!local || !domain || local.length > 64 || address.length > 254 || !dotAtom.test(local)) return false;
    const labels = domain.split(".");
    return labels.every((label) => dnsLabel.test(label)) && dnsSuffix.test(labels.at(-1) ?? "");
  }

  equals(other: EmailAddress): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}
