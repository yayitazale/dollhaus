/** 2027-01-31 as 31 January 2027, the same wherever it is read */
export const dayOf = (date: string) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
