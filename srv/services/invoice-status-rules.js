const SENT_STATUSES = new Set(['Submitted', 'Delivered', 'Rejected', 'Outcome Unknown']);
const PENDING_TRANSMISSION_STATUSES = new Set(['Not Sent', 'Ready to Send']);
const READINESS_REVIEW_STATUSES = new Set(['Not Registered', 'Unsupported Capability', 'Not yet verified', 'Verification Unavailable', 'Ambiguous mapping']);

export const customerInvoicePredicates = Object.freeze({
  total: () => true,
  sent: invoice => SENT_STATUSES.has(invoice.transmissionStatus),
  delivered: invoice => invoice.deliveryStatus === 'Acknowledged',
  paid: invoice => invoice.paymentStatus === 'Paid',
  partiallyPaid: invoice => invoice.paymentStatus === 'Partially Paid',
  rejected: invoice => invoice.transmissionStatus === 'Rejected',
  pendingTransmission: invoice => PENDING_TRANSMISSION_STATUSES.has(invoice.transmissionStatus),
  overdue: invoice => invoice.paymentStatus === 'Overdue',
  eligible: invoice => invoice.eligibilityStatus === 'Eligible',
  notRegistered: invoice => invoice.eligibilityStatus === 'Not Registered',
  unsupportedCapability: invoice => invoice.eligibilityStatus === 'Unsupported Capability',
  notYetVerified: invoice => invoice.eligibilityStatus === 'Not yet verified',
  verificationUnavailable: invoice => invoice.eligibilityStatus === 'Verification Unavailable',
  readinessReview: invoice => READINESS_REVIEW_STATUSES.has(invoice.eligibilityStatus)
});

export const customerInvoiceFilterKeys = Object.freeze({
  sent: 'sent',
  delivered: 'delivered',
  paid: 'paid',
  rejected: 'rejected',
  pendingTransmission: 'pendingTransmission',
  overdue: 'overdue',
  eligible: 'eligible',
  notRegistered: 'notRegistered',
  unsupportedCapability: 'unsupportedCapability',
  notYetVerified: 'notYetVerified',
  verificationUnavailable: 'verificationUnavailable',
  readinessReview: 'readinessReview'
});
