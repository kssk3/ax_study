import { Contact } from "./Contact.js";
import { EmailAddress } from "./EmailAddress.js";

export type ContactChange =
  | { kind: "matched"; name: string; email: string }
  | { kind: "created"; name: string; email: string };

export type UnresolvedReason =
  | "recipient_missing"
  | "recipient_unknown"
  | "recipient_ambiguous"
  | "recipient_conflict"
  | "recipient_email_invalid";

export type RecipientResolution =
  | { resolved: true; contact: Contact; change: ContactChange }
  | { resolved: false; reason: UnresolvedReason; detail: string };

/**
 * Domain service: decides which address-book contact a spoken recipient maps to.
 * Pure — it receives the candidate contacts and never touches storage.
 *
 * Approved default (plan decision B for missing/ambiguous recipients):
 * - name matches one contact, no spoken email → matched
 * - spoken email valid, no match → created (new contact)
 * - spoken email equals the single match → matched
 * - spoken email differs from the single match → conflict (existing record kept)
 * - several matches, unknown name without email, invalid email → unresolved
 */
export class RecipientResolver {
  resolve(
    recipientName: string | null,
    spokenEmail: string | null,
    candidates: readonly Contact[],
  ): RecipientResolution {
    if (!recipientName || recipientName.trim() === "") {
      return unresolved("recipient_missing", "No recipient name was found in the memo.");
    }
    const matches = candidates.filter((c) => c.matchesName(recipientName));
    if (matches.length > 1) {
      return unresolved(
        "recipient_ambiguous",
        `"${recipientName}" matches ${matches.length} contacts.`,
      );
    }

    if (spokenEmail !== null && spokenEmail.trim() !== "") {
      if (!EmailAddress.isValid(spokenEmail)) {
        return unresolved("recipient_email_invalid", `Spoken address "${spokenEmail}" is invalid.`);
      }
      const email = EmailAddress.create(spokenEmail);
      const [existing] = matches;
      if (!existing) {
        const contact = Contact.create(recipientName, email);
        return resolved(contact, "created");
      }
      if (!existing.email.equals(email)) {
        return unresolved(
          "recipient_conflict",
          `Spoken address ${email.value} differs from saved ${existing.email.value}.`,
        );
      }
      return resolved(existing, "matched");
    }

    const [only] = matches;
    if (!only) {
      return unresolved("recipient_unknown", `"${recipientName}" is not in the address book.`);
    }
    return resolved(only, "matched");
  }
}

function resolved(contact: Contact, kind: ContactChange["kind"]): RecipientResolution {
  return {
    resolved: true,
    contact,
    change: { kind, name: contact.name, email: contact.email.value },
  };
}

function unresolved(reason: UnresolvedReason, detail: string): RecipientResolution {
  return { resolved: false, reason, detail };
}
