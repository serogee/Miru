/**
 * Dew rules. Dew rewards showing up, never scores, forms or letters. Each
 * award has a unique event key per person, so a retake or a repeated request
 * never earns the same award twice.
 */
import { daysBetween } from './dates';

export const DEW = {
    starter: 50,
    checkin: 15,
    welcome: 20,
    recap: 25,
} as const;

/** Days without a check-in after which the next one earns the welcome gift. */
export const WELCOME_GAP_DAYS = 7;

export const STARTER_EVENT = 'starter';

export interface DewAward {
    eventKey: string;
    amount: number;
}

/**
 * Returns the awards for saving a new entry on `entryDate`. `previousEntryDate`
 * is the latest earlier saved entry, or null when this is the first one.
 */
export function checkinAwards(
    entryDate: string,
    previousEntryDate: string | null,
): DewAward[] {
    const awards: DewAward[] = [
        { eventKey: `checkin:${entryDate}`, amount: DEW.checkin },
    ];
    if (
        previousEntryDate &&
        daysBetween(previousEntryDate, entryDate) > WELCOME_GAP_DAYS
    )
        awards.push({ eventKey: `welcome:${entryDate}`, amount: DEW.welcome });
    return awards;
}

/** The ledger key for unlocking an item, which costs its price in Dew. */
export function unlockEvent(itemId: string): string {
    return `unlock:${itemId}`;
}

/** Sums ledger amounts into a balance. */
export function balanceOf(entries: { amount: number }[]): number {
    return entries.reduce((sum, entry) => sum + entry.amount, 0);
}
