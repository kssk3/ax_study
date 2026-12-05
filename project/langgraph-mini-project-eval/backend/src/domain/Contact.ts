import { EmailAddress } from "./EmailAddress.js";

/** Entity: an address-book entry, identified by its normalized name. */
export class Contact {
  private constructor(
    readonly name: string,
    readonly email: EmailAddress,
  ) {}

  static create(name: string, email: EmailAddress): Contact {
    return new Contact(name.trim(), email);
  }

  static normalizeName(name: string): string {
    return name.trim().replace(/\s+/g, " ").toLowerCase();
  }

  get key(): string {
    return Contact.normalizeName(this.name);
  }

  matchesName(name: string): boolean {
    return this.key === Contact.normalizeName(name);
  }
}
