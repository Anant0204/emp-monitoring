const { getOrganizationId } = require('../../utils/orgId');
const projectsService = require('./projects.service');
const prisma = require('../../config/db');
const { successResponse, errorResponse } = require('../../utils/response');

// The bill rate and the budget of a project are for admins only: nobody else receives them or can set them
const MONEY_FIELDS = ['billRate', 'billableRate', 'budget', 'totalCosts'];
const seesMoney = (req) => String(req.user?.role).toUpperCase() === 'ADMIN';
const withoutMoney = (data) => Object.fromEntries(Object.entries(data || {}).filter(([key]) => !MONEY_FIELDS.includes(key)));

class ProjectsController {
    async createProject(req, res, next) {
        try {
            const organizationId = await getOrganizationId(req);

            if (!organizationId) {
                return errorResponse(res, 'Organization ID is required', 400);
            }

            const project = await projectsService.createProject(seesMoney(req) ? req.body : withoutMoney(req.body), organizationId);
            return successResponse(res, seesMoney(req) ? project : withoutMoney(project), 'Project created successfully', 201);
        } catch (error) {
            next(error);
        }
    }

    async getProjects(req, res, next) {
        try {
            const organizationId = await getOrganizationId(req);
            let { role, employeeId, userId, email } = req.user || {};
            const queryEmployeeId = req.query.employeeId;

            let effectiveEmployeeId = (queryEmployeeId && queryEmployeeId !== 'null' && queryEmployeeId !== 'undefined')
                ? queryEmployeeId
                : employeeId;

            const isEmployeeRole = String(role).toUpperCase() === 'EMPLOYEE';

            if (!effectiveEmployeeId && isEmployeeRole) {
                if (userId) {
                    const u = await prisma.user.findUnique({
                        where: { id: userId },
                        select: { employeeId: true }
                    });
                    effectiveEmployeeId = u?.employeeId;
                }
                if (!effectiveEmployeeId && email) {
                    const emp = await prisma.employee.findFirst({
                        where: { email },
                        select: { id: true }
                    });
                    effectiveEmployeeId = emp?.id;
                }
            }

            let filter = {};
            if (isEmployeeRole || (queryEmployeeId && queryEmployeeId !== 'null')) {
                filter.employeeId = effectiveEmployeeId;
            }

            console.log(`[ProjectsController.getProjects] userRole: ${role}, effectiveEmployeeId: ${effectiveEmployeeId}, org: ${organizationId}`);

            // Employees get only their own tasks and time
            if (isEmployeeRole) {
                if (!effectiveEmployeeId) return successResponse(res, [], 'Projects fetched successfully');
                filter.viewerEmployeeId = effectiveEmployeeId;
            }

            const projects = await projectsService.getProjects(organizationId, filter);
            return successResponse(res, seesMoney(req) ? projects : projects.map(withoutMoney), 'Projects fetched successfully');
        } catch (error) {
            next(error);
        }
    }

    async assignEmployees(req, res, next) {
        try {
            const { projectId, employeeIds } = req.body;
            const result = await projectsService.assignEmployees(projectId, employeeIds);
            return successResponse(res, result, 'Employees assigned successfully');
        } catch (error) {
            next(error);
        }
    }

    async logTime(req, res, next) {
        try {
            const log = await projectsService.logTime(req.body);
            return successResponse(res, log, 'Time logged successfully', 201);
        } catch (error) {
            next(error);
        }
    }

    async updateProject(req, res, next) {
        try {
            const { id } = req.params;
            // Without the money fields the service keeps the saved rate and budget
            const project = await projectsService.updateProject(id, seesMoney(req) ? req.body : withoutMoney(req.body));
            return successResponse(res, seesMoney(req) ? project : withoutMoney(project), 'Project updated successfully');
        } catch (error) {
            next(error);
        }
    }

    async deleteProject(req, res, next) {
        try {
            const { id } = req.params;
            await projectsService.deleteProject(id);
            return successResponse(res, null, 'Project deleted successfully');
        } catch (error) {
            next(error);
        }
    }
}

module.exports = new ProjectsController();
