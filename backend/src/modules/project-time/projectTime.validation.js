const { z } = require('zod');

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .refine((d) => { const t = new Date(`${d}T00:00:00Z`); return !isNaN(t) && t.toISOString().slice(0, 10) === d; }, 'This date does not exist');
const optionalId = z.string().trim().optional().nullable().transform((v) => v || null);
const description = z.string({ required_error: 'Please write what was done' }).trim()
    .min(3, 'Please write what was done (at least 3 characters)').max(1000, 'The description is too long');

// Time typed by hand
const entrySchema = z.object({
    employeeId: optionalId, // only an admin may choose another person
    date: dateKey,
    projectId: z.string({ required_error: 'Choose a project' }).trim().min(1, 'Choose a project'),
    phaseId: optionalId,
    taskId: optionalId,
    minutes: z.number({ required_error: 'Enter the time', invalid_type_error: 'Enter the time' })
        .int('Time must be whole minutes').min(1, 'Enter the time').max(24 * 60, 'A day has only 24 hours'),
    description,
    billable: z.boolean().default(true),
});

// Timer and agent time: the hours, date, project and task come from the machine and stay as they are
const machineEntrySchema = z.object({ phaseId: optionalId, description, billable: z.boolean() });

const listSchema = z.object({
    from: dateKey,
    to: dateKey,
    employeeId: optionalId,
    projectId: optionalId,
});

module.exports = { entrySchema, machineEntrySchema, listSchema };
