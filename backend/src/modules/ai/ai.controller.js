const { z } = require('zod');
const aiService = require('./ai.service');
const aiChat = require('./ai.chat');
const { getOrganizationId } = require('../../utils/orgId');
const { createAuditLog } = require('../../utils/audit.util');
const { successResponse, errorResponse } = require('../../utils/response');

const flag = z.boolean().optional();
const settingsSchema = z.object({
    enabled: flag,
    dailyQuestionLimit: z.number().int().min(1).max(1000).optional(),
    allowProductivity: flag,
    allowAttendance: flag,
    allowAppUsage: flag,
    allowProjectsTasks: flag,
    allowPayroll: flag,
    allowLocation: flag
}).strict();

const chatSchema = z.object({
    message: z.string().trim().min(1).max(1000),
    history: z.array(z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(8000)
    }).strict()).max(10).optional()
}).strict();

const handle = (work) => async (req, res) => {
    try {
        await work(req, res, await getOrganizationId(req));
    } catch (error) {
        if (!error.statusCode) console.error('[AI]', error.message);
        return errorResponse(res, error.statusCode ? error.message : 'AI request failed', error.statusCode || 500);
    }
};

const getSettings = handle(async (req, res, organizationId) => {
    return successResponse(res, await aiService.getSettings(organizationId), 'AI settings fetched');
});

const updateSettings = handle(async (req, res, organizationId) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) return errorResponse(res, 'Invalid AI settings', 400);

    const settings = await aiService.updateSettings(organizationId, parsed.data);
    await createAuditLog({
        organizationId,
        userId: req.user.employeeId,
        action: 'AI settings updated',
        status: 'Success',
        ipAddress: req.ip,
        metadata: parsed.data
    });
    return successResponse(res, settings, 'AI settings saved');
});

const getUsage = handle(async (req, res, organizationId) => {
    return successResponse(res, await aiService.getUsage(organizationId), 'AI usage fetched');
});

const chat = handle(async (req, res, organizationId) => {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) return errorResponse(res, 'Write a question of up to 1000 characters', 400);

    const result = await aiChat.ask({ ...parsed.data, organizationId, employeeId: req.user.employeeId });
    return successResponse(res, result, 'AI answer');
});

module.exports = { getSettings, updateSettings, getUsage, chat };
