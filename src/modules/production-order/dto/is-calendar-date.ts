import { registerDecorator } from 'class-validator';

/** A real day written `YYYY-MM-DD`; the year 0000 is not accepted by the database. */
export function isCalendarDate(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  if (value.startsWith('0000')) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  // `Date` rolls 30 February over to March: the day has to come back as it was written.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export function IsCalendarDate() {
  return (target: object, propertyName: string) => {
    registerDecorator({
      name: 'isCalendarDate',
      target: target.constructor,
      propertyName,
      validator: {
        validate: isCalendarDate,
        defaultMessage: () => `${propertyName} must be a date in YYYY-MM-DD format`,
      },
    });
  };
}
