import { customerInvoicePredicates } from '../../services/invoice-status-rules.js';

const STATUS_INTENTS = [
  { key: 'pendingTransmission', dimension: 'transmission', label: 'pending transmission', patterns: [/\bpending\s+(?:peppol\s+)?transmission\b/, /\bawaiting\s+(?:peppol\s+)?transmission\b/, /\bnot\s+yet\s+sent\b/, /\bwaiting to be sent\b/, /\bawaiting to be sent\b/] },
  { key: 'delivered', dimension: 'delivery', label: 'delivered', patterns: [/\bdelivered\b/, /\bdelivery\s+acknowledged\b/, /\bdelivery\s+acknowledg(?:e)?ment\b/, /\backnowledged\s+delivery\b/] },
  { key: 'rejected', dimension: 'transmission', label: 'rejected', patterns: [/\brejected\b/, /\brejections?\b/] },
  { key: 'sent', dimension: 'transmission', label: 'sent to Peppol', patterns: [/\bsent\b/, /\bsubmitted\b/, /\btransmitted\b/] },
  { key: 'partiallyPaid', dimension: 'payment', label: 'partially paid', patterns: [/\bpartially\s+paid\b/, /\bpartial\s+payment\b/] },
  { key: 'paid', dimension: 'payment', label: 'paid', patterns: [/\bpaid\b/] },
  { key: 'overdue', dimension: 'payment', label: 'with overdue payments', patterns: [/\boverdue\b/] },
  { key: 'eligible', dimension: 'eligibility', label: 'eligible for Peppol', patterns: [/\beligible\b/, /\beligibility\s+status\b/] },
  { key: 'notRegistered', dimension: 'eligibility', label: 'not registered in Peppol', patterns: [/\bnot\s+registered\b/] },
  { key: 'unsupportedCapability', dimension: 'eligibility', label: 'with unsupported Peppol capability', patterns: [/\bunsupported\b/, /\bcapability\s+not\s+supported\b/] },
  { key: 'notYetVerified', dimension: 'eligibility', label: 'not yet verified for Peppol', patterns: [/\bnot yet verified\b/, /\bunverified\b/] },
  { key: 'verificationUnavailable', dimension: 'eligibility', label: 'with unavailable Peppol verification', patterns: [/\bverification unavailable\b/, /\bverification failed\b/, /\bunavailable peppol verification\b/] },
  { key: 'readinessReview', dimension: 'eligibility', label: 'requiring Peppol readiness review', patterns: [/\bpeppol\s+readiness\b/, /\bregistration\s+status\b/, /\bpeppol\s+eligibility\b/] }
];

const SCOPE_PATTERNS = {
  customers: /\b(customer|customers|outbound|accounts receivable|receivables)\b/,
  suppliers: /\b(supplier|suppliers|inbound|accounts payable|payables)\b/
};

export class RuleBasedAiAdapter {
  async processNaturalLanguageQuery(question, context) {
    const normalized = String(question || '').toLowerCase().replace(/[^a-z0-9\s/-]/g, ' ').replace(/\s+/g, ' ').trim();
    const customerInvoices = context.customerInvoices || [];
    const supplierInvoices = context.supplierInvoices || [];
    const allInvoices = [...customerInvoices, ...supplierInvoices];
    const invoiceMatch = normalized.match(/\b(?:invoice|inv)\s*(?:number|no\.?|#)?\s*((?:\d{5,}|[a-z]{2,}-\d{4,}))\b/i);

    if (invoiceMatch) {
      const invoice = allInvoices.find(row => row.invoiceNumber?.toLowerCase() === invoiceMatch[1].toLowerCase());
      if (!invoice) return this._result(`Invoice ${invoiceMatch[1]} is not available in the current demonstration database.`, [], 'invoice');
      return this._answerInvoice(invoice, normalized);
    }

    const matches = STATUS_INTENTS.filter(intent => intent.patterns.some(pattern => pattern.test(normalized)));
    const hasPartialPaidIntent = matches.some(match => match.key === 'partiallyPaid');
    const hasPendingTransmissionIntent = matches.some(match => match.key === 'pendingTransmission');
    let normalizedMatches = hasPartialPaidIntent ? matches.filter(match => match.key !== 'paid') : matches;
    if (hasPendingTransmissionIntent) normalizedMatches = normalizedMatches.filter(match => match.key !== 'sent');
    const uniqueDimensions = [...new Set(normalizedMatches.map(match => match.dimension))];
    const scope = this._scope(normalized);
    const intent = normalizedMatches.length === 1 ? normalizedMatches[0] : null;
    const totalRequested = /\b(total|all|available|overall|how many|count|number of|show|list|which|summari[sz]e)\b/.test(normalized);
    const hasInvoiceScope = /\b(invoice|invoices|bill|bills)\b/.test(normalized);
    const supplierRouteIntent = /\b(esker|s\/4|sap|routed|routing|processing|processed|parked)\b/.test(normalized);
    const summaryRequested = /\b(summari[sz]e|overview)\b/.test(normalized) && /\bsent\b/.test(normalized) && /\bpaid\b/.test(normalized) && /\breject/.test(normalized);

    if (summaryRequested && (scope === 'customers' || !scope)) return this._customerSummary(customerInvoices);
    if (normalizedMatches.length > 1 || new Set(normalizedMatches.map(match => match.dimension)).size > 1) return this._clarify('Your question combines multiple invoice statuses. Which one should I count: sent, delivered, paid, rejected, pending transmission, overdue, or Peppol eligibility?');
    if (/\bstatus\b/.test(normalized) && normalizedMatches.length === 0) return this._clarify('Which invoice status do you mean: transmission, delivery, payment, eligibility, or supplier processing?');

    if (supplierRouteIntent && (scope === 'suppliers' || (!scope && (!intent || /\b(esker|s\/4|sap)\b/.test(normalized))))) {
      if (!totalRequested) return this._clarify();
      return this._querySuppliers(supplierInvoices, normalized, context);
    }

    if (!intent && totalRequested && hasInvoiceScope && !scope) return this._clarify('Do you mean customer invoices, supplier invoices, or both?');
    if (!intent && totalRequested && scope) {
      const rows = scope === 'customers' ? customerInvoices : supplierInvoices;
      return this._answer(rows, `${scope === 'customers' ? 'customer' : 'supplier'} invoices available`, `${scope}:total`);
    }
    if (!intent && matches.length === 0) return this._clarify();
    if (!totalRequested) return this._clarify('Would you like a count/value or a list of the matching invoices?');

    if (scope === 'customers' && intent.dimension === 'eligibility' && /\bcustomers?\b/.test(normalized) && !hasInvoiceScope) {
      return this._queryCustomers(context.customers || [], intent.key);
    }

    // Delivery, Peppol transmission, payment, and eligibility questions mean customer invoices by default.
    const selectedIntent = hasPartialPaidIntent ? STATUS_INTENTS.find(match => match.key === 'partiallyPaid') : hasPendingTransmissionIntent ? STATUS_INTENTS.find(match => match.key === 'pendingTransmission') : intent;
    const resolvedScope = scope || (selectedIntent.dimension === 'processing' ? 'suppliers' : 'customers');
    if (resolvedScope === 'suppliers') {
      if (selectedIntent.dimension !== 'processing') return this._clarify('That status is defined for customer invoices in this demo. Did you mean customer invoices?');
      return this._querySuppliers(supplierInvoices, normalized, context);
    }
    if (selectedIntent.dimension === 'processing') return this._clarify('Supplier routing and processing applies to supplier invoices. Did you mean supplier invoices?');

    const rows = customerInvoices.filter(customerInvoicePredicates[selectedIntent.key]);
    const answer = this._answer(rows, `customer invoices ${selectedIntent.label}`, `customers:${selectedIntent.key}`);
    if (selectedIntent.dimension === 'payment') answer.text += ' Payment status is based on simulated SAP clearing records.';
    return answer;
  }

  _scope(text) {
    const customer = SCOPE_PATTERNS.customers.test(text);
    const supplier = SCOPE_PATTERNS.suppliers.test(text);
    if (customer === supplier) return null;
    return customer ? 'customers' : 'suppliers';
  }

  _querySuppliers(rows, text, context) {
    let matches = rows;
    let label = 'supplier invoices';
    if (/\besker\b/.test(text)) {
      matches = matches.filter(row => row.confirmedDestination === 'Esker');
      label += ' routed to Esker';
    } else if (/\b(s\/4|sap)\b/.test(text)) {
      matches = matches.filter(row => row.confirmedDestination === 'SAP S/4HANA');
      label += ' routed to SAP S/4HANA';
    } else if (/\bpending\b/.test(text)) {
      matches = matches.filter(row => row.processingStatus === 'Pending');
      label += ' pending processing';
    } else if (/\bprocessed\b/.test(text)) {
      matches = matches.filter(row => ['Processed', 'Parked'].includes(row.processingStatus));
      label += ' successfully processed';
    } else {
      matches = matches.filter(row => row.confirmedDestination != null || ['Processed', 'Parked'].includes(row.processingStatus));
      label += ' routed or processed';
    }
    const partner = this._findPartner(text, context, 'suppliers');
    const companyCode = text.match(/\bcompany\s*(?:code)?\s*(1000|2000)\b/)?.[1];
    if (partner) matches = matches.filter(row => row.partnerName?.toLowerCase() === partner.toLowerCase());
    if (companyCode) matches = matches.filter(row => row.companyCode === companyCode);
    return this._answer(matches, label, 'suppliers:processing');
  }

  _findPartner(text, context, scope) {
    const names = scope === 'customers' ? context.customerNames || [] : context.supplierNames || [];
    return [...names].sort((a, b) => b.length - a.length).find(name => text.includes(name.toLowerCase()));
  }

  _customerSummary(invoices) {
    const groups = [
      ['sent to Peppol', invoices.filter(customerInvoicePredicates.sent)],
      ['delivered', invoices.filter(customerInvoicePredicates.delivered)],
      ['paid', invoices.filter(customerInvoicePredicates.paid)],
      ['rejected', invoices.filter(customerInvoicePredicates.rejected)]
    ];
    const text = groups.map(([label, rows]) => `${rows.length} ${label}; SGD ${this._total(rows).toFixed(2)}`).join('\n');
    const unique = new Map(groups.flatMap(([, rows]) => rows.map(row => [row.ID, row])));
    return this._result(`Customer invoice summary (status groups may overlap):\n${text}`, [...unique.values()].slice(0, 20).map(row => this._reference(row)), 'customers:summary', groups.reduce((sum, [, rows]) => sum + rows.length, 0), groups.reduce((sum, [, rows]) => sum + this._total(rows), 0));
  }

  _queryCustomers(customers, statusKey) {
    const customerPredicates = {
      eligible: customer => customer.registrationStatus === 'Eligible',
      notRegistered: customer => customer.registrationStatus === 'Not Registered',
      unsupportedCapability: customer => customer.registrationStatus === 'Unsupported Capability',
      notYetVerified: customer => customer.registrationStatus === 'Not yet verified',
      verificationUnavailable: customer => customer.registrationStatus === 'Verification Unavailable',
      readinessReview: customer => ['Not Registered', 'Unsupported Capability', 'Not yet verified', 'Verification Unavailable', 'Ambiguous mapping'].includes(customer.registrationStatus)
    };
    const label = STATUS_INTENTS.find(item => item.key === statusKey)?.label || 'requiring Peppol readiness review';
    const matches = customers.filter(customerPredicates[statusKey] || customerPredicates.readinessReview);
    const references = matches.slice(0, 20).map(customer => ({ invoiceNumber: customer.customerNumber, status: customer.registrationStatus, reason: customer.documentCapability || '', id: customer.ID, direction: 'Customer readiness' }));
    return this._result(`${matches.length} customers ${label}.`, references, `customers:readiness:${statusKey}`, matches.length, 0);
  }

  _clarify(text = 'Could you clarify whether you mean customer or supplier invoices, and which measure you want: total count/value, Peppol eligibility, transmission, delivery, payment, or supplier processing?') {
    return { text, references: '[]', count: 0, totalSGD: '0.00', needsClarification: true, intent: 'clarification' };
  }

  _total(rows) { return rows.reduce((sum, row) => sum + Number(row.grossAmount || 0), 0); }

  _reference(row) {
    const customer = row.paymentStatus !== undefined;
    return { invoiceNumber: row.invoiceNumber, status: customer ? `Eligibility ${row.eligibilityStatus}; transmission ${row.transmissionStatus}; delivery ${row.deliveryStatus}; payment ${row.paymentStatus}` : `${row.processingStatus}; route ${row.confirmedDestination || 'Unassigned'}`, reason: row.rejectionReason || row.category || '', id: row.ID, direction: customer ? 'Outbound' : 'Inbound' };
  }

  _answerInvoice(row, text) {
    const customer = row.paymentStatus !== undefined;
    const paymentOnly = /\bpaid\b|\bpayment\b/.test(text) && !/status|transmission|delivery|eligibility/.test(text);
    if (paymentOnly && customer) return this._result(`Invoice ${row.invoiceNumber} payment status is ${row.paymentStatus}; outstanding SGD ${Number(row.outstandingAmount || 0).toFixed(2)}.`, [this._reference(row)], 'invoice:payment', 1, Number(row.grossAmount || 0));
    const answer = customer
      ? `Invoice ${row.invoiceNumber}: eligibility ${row.eligibilityStatus}; validation ${row.validationStatus}; transmission ${row.transmissionStatus}; delivery ${row.deliveryStatus}; payment ${row.paymentStatus}; gross value SGD ${Number(row.grossAmount || 0).toFixed(2)}.`
      : `Invoice ${row.invoiceNumber}: validation ${row.validationStatus}; processing ${row.processingStatus}; destination ${row.confirmedDestination || 'not yet assigned'}; gross value SGD ${Number(row.grossAmount || 0).toFixed(2)}.`;
    return this._result(answer, [this._reference(row)], 'invoice', 1, Number(row.grossAmount || 0));
  }

  _answer(rows, label, intent) {
    const total = this._total(rows);
    const references = rows.slice(0, 20).map(row => this._reference(row));
    return this._result(`${rows.length} ${label}; total gross value SGD ${total.toFixed(2)}.`, references, intent, rows.length, total);
  }

  _result(text, references, intent, count = 0, total = 0) {
    return { text, references: JSON.stringify(references), count, totalSGD: Number(total).toFixed(2), needsClarification: false, intent };
  }
}
