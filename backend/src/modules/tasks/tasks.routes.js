const express = require('express');
const router = express.Router();
const { access } = require('../../middlewares/access.middleware');
const tasksController = require('./tasks.controller');
const authMiddleware = require('../../middlewares/auth.middleware');
const roleMiddleware = require('../../middlewares/role.middleware');

router.use(authMiddleware);

// Task Timer Routes (Declared before generic /:id routes)
router.get('/timer/active', access(), tasksController.getActiveTimer);
router.post('/timer/start', access(), tasksController.startTimer);
router.post('/timer/stop', access(), tasksController.stopTimer);
router.post('/:id/timer/start', access({ id: 'task' }), tasksController.startTimer);
router.post('/:id/timer/stop', access({ id: 'task' }), tasksController.stopTimer);
router.get('/:id/time-logs', access({ id: 'task' }), tasksController.getTaskTimeLogs);

router.post('/', roleMiddleware(['ADMIN', 'MANAGER']), access(), tasksController.createTask);
router.get('/', access(), tasksController.getTasks);
router.get('/board', access(), tasksController.getBoardTasks);
router.get('/analytics/cycle-time', access(), tasksController.getCycleTimeAnalytics);
router.patch('/:id/status', access({ id: 'task' }), tasksController.updateTaskStatus);
router.patch('/:id', roleMiddleware(['ADMIN', 'MANAGER']), access({ id: 'task' }), tasksController.updateTask);
router.delete('/:id', roleMiddleware(['ADMIN', 'MANAGER']), access({ id: 'task' }), tasksController.deleteTask);

module.exports = router;
