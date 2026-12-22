using { mark9.einvoicing as db } from '../db/schema';

@path: '/odata/v4/einvoicing'
service EinvoicingService @(requires: 'authenticated-user') {
  @readonly entity Companies as projection on db.Companies;
  @readonly entity Customers as projection on db.Customers;
  @readonly entity Suppliers as projection on db.Suppliers;
  @readonly entity CustomerInvoices as projection on db.CustomerInvoices;
  @readonly entity SupplierInvoices as projection on db.SupplierInvoices;
  @readonly entity PurchaseOrders as projection on db.PurchaseOrders;
  @readonly entity BusinessRules as projection on db.BusinessRules;
  @readonly entity ExceptionRecords as projection on db.ExceptionRecords;
  @readonly entity AuditLogs as projection on db.AuditLogs;
  @readonly entity TransmissionRecords as projection on db.TransmissionRecords;
  @readonly entity ProcessingRecords as projection on db.ProcessingRecords;

  type OperationResult {
    message : String(500);
    processed : Integer;
    blocked : Integer;
    references : LargeString;
  }
  type QueryResult {
    text : LargeString;
    references : LargeString;
    count : Integer;
    totalSGD : Decimal(15,2);
    needsClarification : Boolean;
    intent : String(40);
  }
  type Kpi {
    code : String(50);
    title : String(100);
    count : Integer;
    totalSGD : Decimal(15,2);
    color : String(20);
    target : String(100);
  }
  type Dashboard {
    kpis : many Kpi;
    customerStatuses : LargeString;
    supplierRouting : LargeString;
    trends : LargeString;
    aging : LargeString;
    rejectionReasons : LargeString;
    recentActivity : LargeString;
    sentOverlapNote : String(300);
  }

  function getDashboard() returns Dashboard;
  action askAssistant(question: String(1000)) returns QueryResult;
  function getDemoState() returns String(1000);

  @requires: 'FinanceUser' action retrieveCustomerInvoices() returns OperationResult;
  @requires: 'FinanceUser' action checkEligibility(invoiceIDs: LargeString) returns OperationResult;
  @requires: 'FinanceUser' action validateCustomerInvoices(invoiceIDs: LargeString) returns OperationResult;
  @requires: 'FinanceUser' action transmitCustomerInvoices(invoiceIDs: LargeString) returns OperationResult;
  @requires: 'FinanceUser' action refreshTransmissionStatus(invoiceIDs: LargeString) returns OperationResult;
  @requires: 'FinanceUser' action refreshPaymentStatus(invoiceIDs: LargeString) returns OperationResult;
  @requires: 'FinanceUser' action reprocessCustomerFailures(invoiceIDs: LargeString) returns OperationResult;
  @requires: 'FinanceUser' action verifyCustomers(customerIDs: LargeString) returns OperationResult;
  @requires: 'APProcessor' action retrieveSupplierInvoices() returns OperationResult;
  @requires: 'APProcessor' action validateSupplierInvoices(invoiceIDs: LargeString) returns OperationResult;
  @requires: 'APProcessor' action routeSupplierInvoices(invoiceIDs: LargeString, destination: String(30)) returns OperationResult;
  @requires: 'APProcessor' action refreshSupplierProcessingStatus(invoiceIDs: LargeString) returns OperationResult;
  @requires: 'APProcessor' action reprocessSupplierFailures(invoiceIDs: LargeString) returns OperationResult;
  @requires: ['FinanceUser', 'APProcessor'] action markExceptionHandled(exceptionID: String(36), remarks: String(600)) returns OperationResult;
  @requires: ['FinanceUser', 'APProcessor'] action revalidateException(exceptionID: String(36)) returns OperationResult;
  @requires: 'DemoAdmin' action setDemoScenario(scenario: String(40)) returns OperationResult;
  @requires: 'DemoAdmin' action simulatePayment(invoiceID: String(36)) returns OperationResult;
  @requires: 'DemoAdmin' action simulateIncomingInvoices() returns OperationResult;
  @requires: 'DemoAdmin' action resetDemoData() returns OperationResult;
  @requires: 'DemoAdmin' action updateBusinessRule(ruleID: String(36), enabled: Boolean, destination: String(30)) returns OperationResult;
}
