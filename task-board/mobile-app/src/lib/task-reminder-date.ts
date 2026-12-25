export function getReminderDate(dueDate: string): Date | null {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueDate);
  let reminderAt: Date;
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]) - 1;
    const day = Number(dateOnly[3]);
    const dueAt = new Date(year, month, day, 9);
    if (
      dueAt.getFullYear() !== year ||
      dueAt.getMonth() !== month ||
      dueAt.getDate() !== day
    ) {
      return null;
    }
    dueAt.setDate(dueAt.getDate() - 1);
    reminderAt = dueAt;
  } else {
    reminderAt = new Date(new Date(dueDate).getTime() - 24 * 60 * 60 * 1000);
  }
  return Number.isNaN(reminderAt.getTime()) ? null : reminderAt;
}
