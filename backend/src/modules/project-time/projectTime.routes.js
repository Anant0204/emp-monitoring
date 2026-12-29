const express = require('express');
const router = express.Router();
const { access } = require('../../middlewares/access.middleware');
const authMiddleware = require('../../middlewares/auth.middleware');
const controller = require('./projectTime.controller');

router.use(authMiddleware);

router.get('/options', access(), controller.options);
router.get('/', access(), controller.list);
router.post('/', access(), controller.create);
router.put('/:id', access({ id: 'projectTime' }), controller.update);
router.delete('/:id', access({ id: 'projectTime' }), controller.remove);

module.exports = router;
