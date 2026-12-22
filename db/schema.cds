namespace mark9.einvoicing;

using { cuid, managed } from '@sap/cds/common';

entity Companies : cuid, managed {
  companyCode : String(4) @mandatory;
  legalName   : String(120) @mandatory;
  country     : String(2) default 'SG';
  currency    : String(3) default 'SGD';
  timeZone    : String(40) default 'Asia/Singapore';
}

entity Customers : cuid, managed {
  customerNumber       : String(20) @mandatory;
  name                 : String(160) @mandatory;
  uen                  : String(20);
  participantID        : String(80);
  participantMapping   : String(30) default 'Mapped';
  registrationStatus   : String(40) default 'Not yet verified';
  documentCapability   : String(60);
  demoScenario         : String(40);
  lastVerificationAt   : Timestamp;
  contacts             : String(200);
}

entity Suppliers : cuid, managed {
  supplierNumber      : String(20) @mandatory;
  name                : String(160) @mandatory;
  uen                 : String(20);
  participantID       : String(80);
  mappingStatus       : String(40) default 'Mapped';
  active              : Boolean default true;
}

entity PeppolParticipants : cuid, managed {
  participantID     : String(80) @mandatory;
  countryCode       : String(2) default 'SG';
  registration      : String(40);
  documentCapability: String(60);
  responseScenario  : String(40) default 'success';
  verifiedAt        : Timestamp;
}

entity CustomerInvoices : cuid, managed {
  invoiceNumber          : String(30) @mandatory;
  companyCode            : String(4) @mandatory;
  customer               : Association to Customers;
  invoiceDate            : Date;
  dueDate                : Date;
  currency               : String(3) default 'SGD';
  netAmount              : Decimal(15,2);
  taxAmount              : Decimal(15,2);
  grossAmount            : Decimal(15,2);
  eligibilityStatus      : String(40) default 'Not Verified';
  validationStatus       : String(40) default 'Not Validated';
  transmissionStatus     : String(40) default 'Not Sent';
  deliveryStatus         : String(40) default 'Not Submitted';
  paymentStatus          : String(40) default 'Unpaid';
  amountReceived         : Decimal(15,2) default 0;
  outstandingAmount      : Decimal(15,2);
  paymentDate            : Date;
  clearingDocument       : String(30);
  providerReference      : String(80);
  correlationID          : String(80);
  idempotencyKey         : String(120);
  rejectionReason        : String(500);
  demoScenario           : String(40);
  demoPaymentAmount      : Decimal(15,2);
  demoClearingDocument   : String(30);
  demoPaymentDate        : Date;
  lastUpdatedAt          : Timestamp;
  items                  : Composition of many CustomerInvoiceItems on items.invoice = $self;
  transmissions          : Composition of many TransmissionRecords on transmissions.customerInvoice = $self;
  paymentRecords         : Composition of many PaymentRecords on paymentRecords.customerInvoice = $self;
  exceptions             : Composition of many ExceptionRecords on exceptions.customerInvoice = $self;
}

entity CustomerInvoiceItems : cuid, managed {
  invoice       : Association to CustomerInvoices;
  lineNumber    : Integer;
  description   : String(180);
  quantity      : Decimal(12,3);
  unitPrice     : Decimal(15,2);
  netAmount     : Decimal(15,2);
  taxRate       : Decimal(5,2);
  taxAmount     : Decimal(15,2);
}

entity SupplierInvoices : cuid, managed {
  invoiceNumber          : String(30) @mandatory;
  supplier               : Association to Suppliers;
  buyerLegalEntity       : String(120);
  companyCode            : String(4);
  invoiceDate            : Date;
  receivedAt             : Timestamp;
  purchaseOrderNumber    : String(30);
  invoiceType            : String(20);
  currency               : String(3) default 'SGD';
  netAmount              : Decimal(15,2);
  taxAmount              : Decimal(15,2);
  grossAmount            : Decimal(15,2);
  validationStatus       : String(40) default 'Not Validated';
  recommendedDestination : String(30);
  confirmedDestination   : String(30);
  processingStatus       : String(40) default 'Pending';
  peppolMessageReference : String(80);
  eskerReference         : String(80);
  sapInvoiceReference    : String(80);
  correlationID          : String(80);
  idempotencyKey         : String(120);
  duplicateOf            : String(30);
  demoScenario           : String(40);
  payload                : LargeString;
  lastUpdatedAt          : Timestamp;
  items                  : Composition of many SupplierInvoiceItems on items.invoice = $self;
  processingRecords      : Composition of many ProcessingRecords on processingRecords.supplierInvoice = $self;
  exceptions             : Composition of many ExceptionRecords on exceptions.supplierInvoice = $self;
}

entity SupplierInvoiceItems : cuid, managed {
  invoice       : Association to SupplierInvoices;
  lineNumber    : Integer;
  description   : String(180);
  quantity      : Decimal(12,3);
  unitPrice     : Decimal(15,2);
  netAmount     : Decimal(15,2);
  taxRate       : Decimal(5,2);
  taxAmount     : Decimal(15,2);
}

entity PurchaseOrders : cuid, managed {
  poNumber      : String(30) @mandatory;
  companyCode   : String(4);
  supplier      : Association to Suppliers;
  status        : String(30) default 'Open';
  totalAmount   : Decimal(15,2);
  currency      : String(3) default 'SGD';
}

entity PaymentRecords : cuid, managed {
  customerInvoice : Association to CustomerInvoices;
  clearingDocument: String(30);
  amount          : Decimal(15,2);
  clearingDate    : Date;
  source          : String(40) default 'Mock SAP S/4HANA AR';
}

entity TransmissionRecords : cuid, managed {
  customerInvoice : Association to CustomerInvoices;
  providerReference: String(80);
  correlationID    : String(80);
  idempotencyKey   : String(120);
  status           : String(40);
  deliveryStatus   : String(40);
  rejectionReason  : String(500);
  submittedAt      : Timestamp;
  responseAt       : Timestamp;
}

entity ProcessingRecords : cuid, managed {
  supplierInvoice : Association to SupplierInvoices;
  destination     : String(30);
  reference       : String(80);
  status          : String(40);
  submittedAt     : Timestamp;
  responseAt      : Timestamp;
  message         : String(500);
}

entity InvoiceAttachments : cuid, managed {
  customerInvoice : Association to CustomerInvoices;
  supplierInvoice : Association to SupplierInvoices;
  fileName        : String(180);
  mediaType       : String(100);
  content         : LargeBinary;
}

entity EligibilityChecks : cuid, managed {
  customer           : Association to Customers;
  customerInvoice    : Association to CustomerInvoices;
  participantID      : String(80);
  status             : String(40);
  capability         : String(60);
  checkedAt          : Timestamp;
  message            : String(500);
}

entity BusinessRules : cuid, managed {
  ruleKey       : String(60) @mandatory;
  title         : String(160);
  description   : String(500);
  enabled       : Boolean default true;
  companyCode   : String(4);
  destination   : String(30);
  priority      : Integer;
}

entity ExceptionRecords : cuid, managed {
  customerInvoice : Association to CustomerInvoices;
  supplierInvoice : Association to SupplierInvoices;
  invoiceNumber   : String(30);
  businessPartner : String(160);
  direction       : String(20);
  category        : String(80);
  errorDescription: String(600);
  recommendation  : String(600);
  responsibleRole: String(60);
  failedAt        : Timestamp;
  retryHistory    : Integer default 0;
  currentStatus   : String(40) default 'Open';
  manualRemarks   : String(600);
}

entity AuditLogs : cuid, managed {
  eventType     : String(80);
  entityType    : String(60);
  entityID      : String(36);
  invoiceNumber : String(30);
  actor         : String(100);
  role          : String(60);
  outcome       : String(40);
  details       : LargeString;
  correlationID : String(80);
}

entity IntegrationEvents : cuid, managed {
  systemName    : String(40);
  operation     : String(80);
  correlationID : String(80);
  outcome       : String(40);
  payload       : LargeString;
  occurredAt    : Timestamp;
}

entity DemoConfiguration : cuid, managed {
  configKey     : String(80) @mandatory;
  configValue   : String(500);
  description   : String(300);
}
