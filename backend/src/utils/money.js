// All money is Indian rupees. Used for emails and notifications.
const rupees = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
});

const formatINR = (value) => rupees.format(Number(value) || 0);

module.exports = { formatINR };
