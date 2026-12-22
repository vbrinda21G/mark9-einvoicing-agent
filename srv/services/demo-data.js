import cds from '@sap/cds';

const now = new Date();
const isoDate = (offsetDays = 0) => new Date(now.getTime() + offsetDays * 86400000).toISOString().slice(0, 10);
const timestamp = () => now.toISOString();
const customers = [
  'Merlion Industrial Supplies Pte. Ltd.', 'Straits Digital Services Pte. Ltd.', 'Pacific Harbour Trading Pte. Ltd.',
  'Jurong Business Systems Pte. Ltd.', 'Marina Facilities Pte. Ltd.', 'Tuas Logistics Pte. Ltd.',
  'Lion City Components Pte. Ltd.', 'Orchid Medical Technologies Pte. Ltd.', 'Sentosa Hospitality Group Pte. Ltd.',
  'Changi Precision Engineering Pte. Ltd.', 'Crescent Retail Solutions Pte. Ltd.', 'Evergreen Food Industries Pte. Ltd.',
  'Keppel Marine Services Pte. Ltd.', 'Pioneer Cloud Networks Pte. Ltd.', 'Northstar Packaging Pte. Ltd.',
  'Gardens Property Services Pte. Ltd.', 'Red Dot Safety Systems Pte. Ltd.', 'Summit Office Products Pte. Ltd.',
  'Civic Energy Partners Pte. Ltd.', 'Bluewater Distribution Pte. Ltd.'
];
const suppliers = [
  'Lion City Components Pte. Ltd.', 'Orchid Office Systems Pte. Ltd.', 'Tuas Freight Services Pte. Ltd.',
  'Harbour Industrial Parts Pte. Ltd.', 'Crescent IT Solutions Pte. Ltd.', 'Evergreen Packaging Pte. Ltd.',
  'Marina Engineering Works Pte. Ltd.', 'Pioneer Safety Supplies Pte. Ltd.', 'Northstar Facilities Pte. Ltd.',
  'Red Dot Telecom Pte. Ltd.', 'Sentosa Catering Services Pte. Ltd.', 'Keppel Equipment Rentals Pte. Ltd.',
  'Summit Chemicals Pte. Ltd.', 'Bluewater Office Furniture Pte. Ltd.', 'Jurong Calibration Labs Pte. Ltd.'
];
const registrationStates = ['Eligible', 'Not Registered', 'Unsupported Capability', 'Not yet verified', 'Verification Unavailable', 'Ambiguous mapping'];
const invoiceStates = [
  ['Eligible','Valid','Delivered','Unpaid'], ['Eligible','Valid','Delivered','Paid'], ['Eligible','Valid','Submitted','Partially Paid'],
  ['Eligible','Valid','Rejected','Unpaid'], ['Not Registered','Valid','Not Sent','Overdue'], ['Eligible','Valid','Not Sent','Unpaid'],
  ['Not yet verified','Not Validated','Not Sent','Unpaid'], ['Unsupported Capability','Valid','Not Sent','Unpaid'],
  ['Verification Unavailable','Valid','Not Sent','Unpaid'], ['Eligible','Invalid','Not Sent','Unpaid'],
  ['Eligible','Valid','Transmission Failed','Unpaid'], ['Eligible','Valid','Outcome Unknown','Unpaid'],
  ['Eligible','Valid','Delivered','Overdue'], ['Eligible','Valid','Delivered','Partially Paid'], ['Eligible','Valid','Not Sent','Paid']
];

export async function seedDemoData(db = cds.db) {
  const { Companies, Customers, Suppliers, PeppolParticipants, CustomerInvoices, CustomerInvoiceItems,
    SupplierInvoices, SupplierInvoiceItems, PurchaseOrders, PaymentRecords, TransmissionRecords,
    ProcessingRecords, EligibilityChecks, BusinessRules, ExceptionRecords, AuditLogs, DemoConfiguration } = cds.entities('mark9.einvoicing');
  if ((await db.read(Companies).limit(1)).length) return false;

  const companyRows = [
    { ID: cds.utils.uuid(), companyCode: '1000', legalName: 'Mark9 Singapore Holdings Pte. Ltd.', country: 'SG', currency: 'SGD', timeZone: 'Asia/Singapore' },
    { ID: cds.utils.uuid(), companyCode: '2000', legalName: 'Mark9 Regional Services Pte. Ltd.', country: 'SG', currency: 'SGD', timeZone: 'Asia/Singapore' }
  ];
  await db.insert(companyRows).into(Companies);
  const customerRows = customers.map((name, i) => ({
    ID: cds.utils.uuid(), customerNumber: `C${String(41000 + i).padStart(6, '0')}`, name,
    uen: `T${String(20 + i).padStart(2, '0')}000${String(i + 1).padStart(4, '0')}X`,
    participantID: i === 19 ? null : `0195:SGDEMO${String(1000 + i)}`,
    participantMapping: i === 19 ? 'Missing' : i === 17 ? 'Ambiguous' : 'Mapped',
    registrationStatus: registrationStates[i % registrationStates.length],
    documentCapability: i % 7 === 2 ? 'Unsupported' : 'BIS Billing 3.0',
    lastVerificationAt: i % 4 === 0 ? null : timestamp(),
    contacts: `finance${i + 1}@example.invalid`
  }));
  await db.insert(customerRows).into(Customers);
  const supplierRows = suppliers.map((name, i) => ({
    ID: cds.utils.uuid(), supplierNumber: `S${String(52000 + i).padStart(6, '0')}`, name,
    uen: `T${String(30 + i).padStart(2, '0')}000${String(i + 1).padStart(4, '0')}Y`,
    participantID: `0195:SGSUP${String(2000 + i)}`, mappingStatus: i === 14 ? 'Missing Mapping' : 'Mapped', active: true
  }));
  await db.insert(supplierRows).into(Suppliers);
  const participantRows = customerRows.filter(c => c.participantID).map(c => ({ ID: cds.utils.uuid(), participantID: c.participantID, countryCode: 'SG', registration: c.registrationStatus, documentCapability: c.documentCapability, responseScenario: 'success', verifiedAt: timestamp() }));
  await db.insert(participantRows).into(PeppolParticipants);

  const customerInvoiceRows = [];
  const customerItemRows = [];
  const transmissionRows = [];
  const paymentRows = [];
  const exceptionRows = [];
  for (let i = 0; i < 30; i++) {
    const [eligibilityStatus, validationStatus, transmissionStatus, paymentStatus] = invoiceStates[i % invoiceStates.length];
    const customer = customerRows[i % customerRows.length];
    const net = 850 + ((i * 917) % 14750) + (i % 3) * 0.25;
    const tax = Math.round(net * 9) / 100;
    const gross = Math.round((net + tax) * 100) / 100;
    const received = paymentStatus === 'Paid' ? gross : paymentStatus === 'Partially Paid' ? Math.round(gross * 0.4 * 100) / 100 : 0;
    const invoiceNumber = String(90000101 + i);
    const invoice = {
      ID: cds.utils.uuid(), invoiceNumber, companyCode: i % 2 ? '1000' : '2000', customer_ID: customer.ID,
      invoiceDate: isoDate(-((30 - i) * 2)), dueDate: isoDate(i % 5 === 0 ? -12 : 20 + i), currency: 'SGD',
      netAmount: net.toFixed(2), taxAmount: tax.toFixed(2), grossAmount: gross.toFixed(2), eligibilityStatus,
      validationStatus, transmissionStatus, deliveryStatus: transmissionStatus === 'Delivered' ? 'Acknowledged' : transmissionStatus === 'Submitted' ? 'Pending' : transmissionStatus === 'Rejected' ? 'Rejected' : 'Not Submitted',
      paymentStatus, amountReceived: received.toFixed(2), outstandingAmount: (gross - received).toFixed(2),
      paymentDate: paymentStatus === 'Paid' ? isoDate(-2) : null, clearingDocument: paymentStatus === 'Paid' || paymentStatus === 'Partially Paid' ? `CLR-${invoiceNumber}` : null,
      providerReference: ['Submitted','Delivered','Rejected','Outcome Unknown'].includes(transmissionStatus) ? `PP-${invoiceNumber}-DEMO` : null,
      correlationID: `COR-C-${invoiceNumber}`, idempotencyKey: `OUT-${invoiceNumber}`, rejectionReason: transmissionStatus === 'Rejected' ? 'Receiver tax registration mismatch; confirm customer master data.' : null,
      lastUpdatedAt: timestamp(), demoScenario: transmissionStatus === 'Outcome Unknown' ? 'connectivity-failure' : undefined,
      demoPaymentAmount: paymentStatus === 'Unpaid' && i === 0 ? gross.toFixed(2) : undefined,
      demoClearingDocument: paymentStatus === 'Unpaid' && i === 0 ? `CLR-${invoiceNumber}-NEXT` : undefined,
      demoPaymentDate: paymentStatus === 'Unpaid' && i === 0 ? isoDate(0) : undefined
    };
    customerInvoiceRows.push(invoice);
    customerItemRows.push({ ID: cds.utils.uuid(), invoice_ID: invoice.ID, lineNumber: 1, description: `Professional services and materials — ${customer.name}`, quantity: '1.000', unitPrice: net.toFixed(2), netAmount: net.toFixed(2), taxRate: '9.00', taxAmount: tax.toFixed(2) });
    if (invoice.providerReference) transmissionRows.push({ ID: cds.utils.uuid(), customerInvoice_ID: invoice.ID, providerReference: invoice.providerReference, correlationID: invoice.correlationID, idempotencyKey: invoice.idempotencyKey, status: transmissionStatus, deliveryStatus: invoice.deliveryStatus, rejectionReason: invoice.rejectionReason, submittedAt: timestamp(), responseAt: timestamp() });
    if (received > 0) paymentRows.push({ ID: cds.utils.uuid(), customerInvoice_ID: invoice.ID, clearingDocument: invoice.clearingDocument, amount: received.toFixed(2), clearingDate: invoice.paymentDate || isoDate(-1), source: 'Mock SAP S/4HANA AR' });
    if (transmissionStatus === 'Rejected' || eligibilityStatus === 'Not Registered' || validationStatus === 'Invalid' || transmissionStatus === 'Outcome Unknown') {
      const category = transmissionStatus === 'Rejected' ? 'Provider rejection' : transmissionStatus === 'Outcome Unknown' ? 'Unknown transmission outcome' : validationStatus === 'Invalid' ? 'Invoice validation failure' : 'Customer not registered in Peppol';
      exceptionRows.push({ ID: cds.utils.uuid(), customerInvoice_ID: invoice.ID, invoiceNumber, businessPartner: customer.name, direction: 'Outbound', category, errorDescription: invoice.rejectionReason || `${category} requires review before transmission.`, recommendation: 'Review the customer master and invoice payload, then revalidate before processing.', responsibleRole: 'AR Specialist', failedAt: timestamp(), retryHistory: 0, currentStatus: 'Open' });
    }
  }
  await db.insert(customerInvoiceRows).into(CustomerInvoices);
  await db.insert(customerItemRows).into(CustomerInvoiceItems);
  if (transmissionRows.length) await db.insert(transmissionRows).into(TransmissionRecords);
  if (paymentRows.length) await db.insert(paymentRows).into(PaymentRecords);
  if (exceptionRows.length) await db.insert(exceptionRows).into(ExceptionRecords);
  const outboundExceptionCount = exceptionRows.length;

  const poRows = suppliers.slice(0, 10).map((_, i) => ({ ID: cds.utils.uuid(), poNumber: `45000${100 + i}`, companyCode: i % 2 ? '1000' : '2000', supplier_ID: supplierRows[i].ID, status: 'Open', totalAmount: (5000 + i * 1200).toFixed(2), currency: 'SGD' }));
  await db.insert(poRows).into(PurchaseOrders);
  const supplierInvoiceRows = [];
  const supplierItemRows = [];
  const processingRows = [];
  for (let i = 0; i < 20; i++) {
    const supplier = supplierRows[i % supplierRows.length];
    const net = 620 + ((i * 1183) % 9800);
    const tax = Math.round(net * 9) / 100;
    const gross = Math.round((net + tax) * 100) / 100;
    const scenario = i === 9 ? 'duplicate' : i === 12 ? 'esker-failure' : i === 16 ? 'sap-failure' : undefined;
    const companyCode = i % 2 ? '1000' : '2000';
    const destination = companyCode === '1000' ? 'Esker' : 'SAP S/4HANA';
    const processingStatus = i < 5 ? (i % 2 ? 'Parked' : 'Processed') : i === 9 ? 'Exception' : i === 12 || i === 16 ? 'Failed' : i < 12 ? 'Submitted' : 'Pending';
    const invoiceNumber = `SUP-${String(700100 + i)}`;
    const invoice = {
      ID: cds.utils.uuid(), invoiceNumber, supplier_ID: supplier.ID,
      buyerLegalEntity: i % 2 ? 'Mark9 Singapore Holdings Pte. Ltd.' : 'Mark9 Regional Services Pte. Ltd.',
      companyCode, invoiceDate: isoDate(-i - 2), receivedAt: timestamp(),
      purchaseOrderNumber: i === 7 ? 'PO-INVALID-77' : (i % 4 === 0 ? null : poRows[i % poRows.length].poNumber),
      invoiceType: i % 4 === 0 ? 'Non-PO' : 'PO', currency: 'SGD', netAmount: net.toFixed(2), taxAmount: tax.toFixed(2), grossAmount: gross.toFixed(2),
      validationStatus: i === 7 ? 'Invalid' : supplier.mappingStatus === 'Missing Mapping' ? 'Needs Review' : 'Valid',
      recommendedDestination: destination, confirmedDestination: i < 12 && i !== 9 ? destination : null, processingStatus,
      peppolMessageReference: `MSG-SG-${invoiceNumber}`, eskerReference: destination === 'Esker' && i < 5 ? `ESK-${invoiceNumber}` : null,
      sapInvoiceReference: destination === 'SAP S/4HANA' && i < 5 ? `SAP-PARK-${invoiceNumber}` : null,
      correlationID: `COR-S-${invoiceNumber}`, idempotencyKey: `IN-${invoiceNumber}`, duplicateOf: i === 9 ? 'SUP-700101' : null,
      payload: `<Invoice><ID>${invoiceNumber}</ID><DocumentCurrencyCode>SGD</DocumentCurrencyCode><TaxTotal>${tax.toFixed(2)}</TaxTotal><LegalNote>Fictional demo payload; not certified.</LegalNote></Invoice>`,
      lastUpdatedAt: timestamp(), demoScenario: scenario
    };
    supplierInvoiceRows.push(invoice);
    supplierItemRows.push({ ID: cds.utils.uuid(), invoice_ID: invoice.ID, lineNumber: 1, description: `Demo procurement item ${i + 1}`, quantity: '1.000', unitPrice: net.toFixed(2), netAmount: net.toFixed(2), taxRate: '9.00', taxAmount: tax.toFixed(2) });
    if (['Processed','Parked','Submitted','Failed'].includes(processingStatus) && i !== 9) processingRows.push({ ID: cds.utils.uuid(), supplierInvoice_ID: invoice.ID, destination, reference: invoice.eskerReference || invoice.sapInvoiceReference || `${destination === 'Esker' ? 'ESK' : 'SAP'}-${invoiceNumber}`, status: processingStatus, submittedAt: timestamp(), responseAt: timestamp(), message: scenario || 'Mock downstream response' });
    if (processingStatus === 'Exception' || processingStatus === 'Failed' || invoice.validationStatus !== 'Valid') {
      const category = i === 9 ? 'Duplicate invoice' : supplier.mappingStatus === 'Missing Mapping' ? 'Missing supplier master mapping' : i === 7 ? 'Invalid purchase order reference' : destination === 'Esker' ? 'Esker processing failure' : 'SAP processing failure';
      exceptionRows.push({ ID: cds.utils.uuid(), supplierInvoice_ID: invoice.ID, invoiceNumber, businessPartner: supplier.name, direction: 'Inbound', category, errorDescription: `${category}: ${invoiceNumber} is held for review.`, recommendation: 'Resolve supplier master, duplicate, PO, or destination issue before safe reprocessing.', responsibleRole: 'AP Specialist', failedAt: timestamp(), retryHistory: 0, currentStatus: 'Open' });
    }
  }
  await db.insert(supplierInvoiceRows).into(SupplierInvoices);
  await db.insert(supplierItemRows).into(SupplierInvoiceItems);
  if (processingRows.length) await db.insert(processingRows).into(ProcessingRecords);
  const inboundExceptions = exceptionRows.slice(outboundExceptionCount);
  if (inboundExceptions.length) await db.insert(inboundExceptions).into(ExceptionRecords);
  const eligibilityRows = customerRows.map(customer => ({ ID: cds.utils.uuid(), customer_ID: customer.ID, participantID: customer.participantID, status: customer.registrationStatus, capability: customer.documentCapability, checkedAt: customer.lastVerificationAt || null, message: 'Fictional demonstration baseline.' }));
  await db.insert(eligibilityRows).into(EligibilityChecks);
  await db.insert([
    { ID: cds.utils.uuid(), ruleKey: 'PEPPOL_ELIGIBLE_ONLY', title: 'Eligibility required', description: 'Only eligible and validated customer invoices may be submitted.', enabled: true, priority: 10 },
    { ID: cds.utils.uuid(), ruleKey: 'ROUTE_1000', title: 'Company 1000 default route', description: 'Supplier invoices for company code 1000 route to Esker by default.', enabled: true, companyCode: '1000', destination: 'Esker', priority: 10 },
    { ID: cds.utils.uuid(), ruleKey: 'ROUTE_2000', title: 'Company 2000 default route', description: 'Supplier invoices for company code 2000 route to SAP S/4HANA by default.', enabled: true, companyCode: '2000', destination: 'SAP S/4HANA', priority: 10 },
    { ID: cds.utils.uuid(), ruleKey: 'PO_REQUIRED', title: 'PO reference review', description: 'PO supplier invoices with missing or invalid purchase order references require review.', enabled: true, priority: 20 },
    { ID: cds.utils.uuid(), ruleKey: 'DUPLICATE_BLOCK', title: 'Block duplicates', description: 'Duplicate invoices must be blocked by invoice number and idempotency key.', enabled: true, priority: 1 }
  ]).into(BusinessRules);
  await db.insert([
    { ID: cds.utils.uuid(), configKey: 'integrationMode', configValue: 'mock', description: 'Mock integrations only; no external calls.' },
    { ID: cds.utils.uuid(), configKey: 'providerScenario', configValue: 'success', description: 'Provider response scenario: success, provider-rejection, connectivity-failure.' },
    { ID: cds.utils.uuid(), configKey: 'demoTimezone', configValue: 'Asia/Singapore', description: 'Display timezone for this fictional dataset.' }
  ]).into(DemoConfiguration);
  await db.insert({ ID: cds.utils.uuid(), eventType: 'DEMO_DATA_SEEDED', entityType: 'DemoConfiguration', actor: 'system', role: 'Demo Administrator', outcome: 'Success', details: 'Fictional Singapore demo dataset initialized.', correlationID: `SEED-${Date.now()}` }).into(AuditLogs);
  return true;
}
