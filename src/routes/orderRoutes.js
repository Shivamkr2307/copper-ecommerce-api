const express = require('express');
const orderController = require('../controllers/orderController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.post('/', orderController.placeOrder);
router.get('/my-orders', orderController.getMyOrders);
router.get('/', authorize('admin'), orderController.getAllOrders);
router.get('/:id', orderController.getOrderById);
router.patch('/:id/status', authorize('admin'), orderController.updateOrderStatus);

module.exports = router;
