// All money in the app is Indian rupees.
const rupees = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
});

export const formatINR = (value) => rupees.format(Number(value) || 0);

// Plain text for PDFs: the standard PDF font cannot draw the rupee sign
export const formatINRPlain = (value) => 'Rs. ' + new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
}).format(Number(value) || 0);
