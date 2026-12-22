import cds from '@sap/cds';
import { createAdapters } from './adapters/adapter-factory.js';
import { seedDemoData } from './services/demo-data.js';
import { customerInvoicePredicates } from './services/invoice-status-rules.js';

const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
const money = value => Number(Number(value || 0).toFixed(2));
const idsFrom = value => {
  try { const result = JSON.parse(value || '[]'); return Array.isArray(result) ? result : [result]; }
  catch { return String(value || '').split(',').map(x => x.trim()).filter(Boolean); }
};
const isoNow = () => new Date().toISOString();
const dateToday = () => new Date().toISOString().slice(0, 10);

export default class EinvoicingService extends cds.ApplicationService {
  async init() {
    await super.init();
    this.adapters = createAdapters();
    this.demoScenario = 'success';
    await seedDemoData(cds.db);
    const E = cds.entities('mark9.einvoicing');
    const db = cds.db;
    const audit = async (eventType, entityType, entityID, invoiceNumber, outcome, details = '') => {
      await db.run(INSERT.into(E.AuditLogs).entries({ ID: cds.utils.uuid(), eventType, entityType, entityID, invoiceNumber, actor: this.context?.user?.id || 'demo.finance', role: this.context?.user?.roles?.join(',') || 'Finance User', outcome, details, correlationID: `AUD-${Date.now()}-${Math.random().toString(16).slice(2, 8)}` }));
    };
    const result = (message, processed = 0, blocked = 0, refs = []) => ({ message, processed, blocked, references: JSON.stringify(refs) });
    const loadInvoices = async (entity, ids) => ids.length ? db.run(SELECT.from(entity).where({ ID: { in: ids } })) : db.run(SELECT.from(entity));

    this.on('getDashboard', async () => {
      const [customers, suppliers, exceptions, auditLogs] = await Promise.all([
        db.run(SELECT.from(E.CustomerInvoices)), db.run(SELECT.from(E.SupplierInvoices)),
        db.run(SELECT.from(E.ExceptionRecords)), db.run(SELECT.from(E.AuditLogs).orderBy('createdAt desc').limit(8))
      ]);
      const kpi = (code, title, rows, predicate, color, target, amountField = 'grossAmount') => {
        const matched = rows.filter(predicate);
        return { code, title, count: matched.length, totalSGD: money(matched.reduce((sum, item) => sum + Number(item[amountField] || 0), 0)).toFixed(2), color, target };
      };
      const outbound = [
        kpi('customerTotal','Total customer invoices',customers,customerInvoicePredicates.total,'blue','CustomerInvoices'),
        kpi('sent','Invoices sent to Peppol',customers,customerInvoicePredicates.sent,'blue','CustomerInvoices'),
        kpi('delivered','Delivered invoices',customers,customerInvoicePredicates.delivered,'blue','CustomerInvoices'),
        kpi('paid','Paid invoices',customers,customerInvoicePredicates.paid,'green','CustomerInvoices'),
        kpi('rejected','Rejected invoices',customers,customerInvoicePredicates.rejected,'red','CustomerInvoices'),
        kpi('pendingTransmission','Pending transmission',customers,customerInvoicePredicates.pendingTransmission,'amber','CustomerInvoices'),
        kpi('overdue','Overdue payments',customers,customerInvoicePredicates.overdue,'red','CustomerInvoices'),
        kpi('notRegistered','Customers not registered in Peppol',customers,customerInvoicePredicates.notRegistered,'grey','CustomerInvoices')
      ];
      const inbound = [
        kpi('supplierTotal','Total received invoices',suppliers,() => true,'blue','SupplierInvoices'),
        kpi('sentEsker','Invoices sent to Esker',suppliers,x => x.confirmedDestination === 'Esker' && ['Submitted','Processed','Failed'].includes(x.processingStatus),'blue','SupplierInvoices'),
        kpi('sentSap','Invoices sent to SAP S/4HANA',suppliers,x => x.confirmedDestination === 'SAP S/4HANA' && ['Submitted','Parked','Failed'].includes(x.processingStatus),'blue','SupplierInvoices'),
        kpi('supplierProcessed','Successfully processed invoices',suppliers,x => ['Processed','Parked'].includes(x.processingStatus),'green','SupplierInvoices'),
        kpi('supplierPending','Pending processing',suppliers,x => x.processingStatus === 'Pending','amber','SupplierInvoices'),
        (() => {
          const open = exceptions.filter(x => x.currentStatus === 'Open');
          const customerIds = new Set(open.map(x => x.customerInvoice_ID).filter(Boolean));
          const supplierIds = new Set(open.map(x => x.supplierInvoice_ID).filter(Boolean));
          const value = [...customers.filter(x => customerIds.has(x.ID)), ...suppliers.filter(x => supplierIds.has(x.ID))].reduce((sum, x) => sum + Number(x.grossAmount || 0), 0);
          return { code: 'exceptions', title: 'Exceptions', count: open.length, totalSGD: money(value).toFixed(2), color: 'red', target: 'ExceptionRecords' };
        })()
      ];
      const customerStatuses = ['Not Sent','Submitted','Delivered','Rejected','Transmission Failed','Outcome Unknown'].map(status => ({ status, count: customers.filter(x => x.transmissionStatus === status).length }));
      const supplierRouting = ['Esker','SAP S/4HANA','Unassigned'].map(destination => ({ destination, count: suppliers.filter(x => (x.confirmedDestination || 'Unassigned') === destination).length }));
      const trends = Array.from({ length: 6 }, (_, index) => {
        const start = customers.length ? Math.floor(index * customers.length / 6) : 0;
        const end = Math.floor((index + 1) * customers.length / 6);
        return { period: `Batch ${index + 1}`, outbound: customers.slice(start, end).filter(x => ['Submitted','Delivered','Rejected'].includes(x.transmissionStatus)).length, inbound: suppliers.slice(start, end).filter(x => ['Processed','Parked'].includes(x.processingStatus)).length };
      });
      const aging = [
        { bucket: 'Current', count: customers.filter(x => x.paymentStatus === 'Unpaid' && x.dueDate >= dateToday()).length },
        { bucket: '1–30 days', count: customers.filter(x => x.paymentStatus === 'Overdue' && x.dueDate >= new Date(Date.now() - 30 * 86400000).toISOString().slice(0,10)).length },
        { bucket: '31–60 days', count: customers.filter(x => x.paymentStatus === 'Overdue' && x.dueDate < new Date(Date.now() - 30 * 86400000).toISOString().slice(0,10)).length }
      ];
      const rejectionReasons = Object.entries(customers.filter(x => x.transmissionStatus === 'Rejected').reduce((acc, x) => { const reason = x.rejectionReason || 'Other provider rejection'; acc[reason] = (acc[reason] || 0) + 1; return acc; }, {})).map(([reason, count]) => ({ reason, count }));
      return { kpis: [...outbound, ...inbound], customerStatuses: JSON.stringify(customerStatuses), supplierRouting: JSON.stringify(supplierRouting), trends: JSON.stringify(trends), aging: JSON.stringify(aging), rejectionReasons: JSON.stringify(rejectionReasons), recentActivity: JSON.stringify(auditLogs), sentOverlapNote: 'Sent is a lifecycle milestone and may overlap with delivered, paid, rejected later, or otherwise updated invoices. Payment is sourced separately from mock SAP clearing records.' };
    });

    this.on('askAssistant', async req => {
      const [customerInvoices, supplierInvoices, customers, suppliers] = await Promise.all([
        db.run(SELECT.from(E.CustomerInvoices)), db.run(SELECT.from(E.SupplierInvoices)), db.run(SELECT.from(E.Customers)), db.run(SELECT.from(E.Suppliers))
      ]);
      const customerById = Object.fromEntries(customers.map(x => [x.ID, x]));
      const supplierById = Object.fromEntries(suppliers.map(x => [x.ID, x]));
      const addNames = rows => rows.map(x => ({ ...x, partnerName: x.customer_ID ? customerById[x.customer_ID]?.name : supplierById[x.supplier_ID]?.name }));
      return this.adapters.ai.processNaturalLanguageQuery(req.data.question || '', { customerInvoices: addNames(customerInvoices), supplierInvoices: addNames(supplierInvoices), customers, customerNames: customers.map(x => x.name), supplierNames: suppliers.map(x => x.name) });
    });

    this.on('getDemoState', async () => JSON.stringify({ scenario: this.demoScenario, customerCount: (await db.run(SELECT.from(E.CustomerInvoices))).length, supplierCount: (await db.run(SELECT.from(E.SupplierInvoices))).length, mode: 'Offline simulation' }));

    this.on('retrieveCustomerInvoices', async () => {
      const response = await this.adapters.sap.getCustomerInvoices();
      await audit('SAP_INVOICE_RETRIEVAL','CustomerInvoice',null,null,'Success',`Mock SAP source; current seeded worklist retained. Retrieved response count ${response.invoices.length}.`);
      return result('Customer invoices refreshed from the simulated SAP S/4HANA service.', (await db.run(SELECT.from(E.CustomerInvoices))).length);
    });

    this.on('checkEligibility', async req => {
      const invoices = await loadInvoices(E.CustomerInvoices, idsFrom(req.data.invoiceIDs)); let processed = 0;
      for (const invoice of invoices) {
        const customer = await db.run(SELECT.one.from(E.Customers).where({ ID: invoice.customer_ID }));
        if (!customer) continue;
        const verified = await this.adapters.peppol.verifyParticipant(customer);
        await db.run(UPDATE(E.CustomerInvoices).set({ eligibilityStatus: verified.status, lastUpdatedAt: isoNow() }).where({ ID: invoice.ID }));
        await db.run(INSERT.into(E.EligibilityChecks).entries({ ID: cds.utils.uuid(), customer_ID: customer.ID, customerInvoice_ID: invoice.ID, participantID: customer.participantID, status: verified.status, capability: customer.documentCapability, checkedAt: isoNow(), message: verified.message }));
        await audit('PEPPOL_ELIGIBILITY_CHECK','CustomerInvoice',invoice.ID,invoice.invoiceNumber,verified.status,verified.message); processed++;
      }
      return result('Peppol eligibility checks completed.', processed, invoices.length - processed);
    });

    this.on('validateCustomerInvoices', async req => {
      const invoices = await loadInvoices(E.CustomerInvoices, idsFrom(req.data.invoiceIDs)); let processed = 0;
      for (const invoice of invoices) {
        const response = await this.adapters.peppol.validateInvoicePayload(invoice);
        const status = response.valid ? 'Valid' : 'Invalid';
        await db.run(UPDATE(E.CustomerInvoices).set({ validationStatus: status, transmissionStatus: response.valid && invoice.eligibilityStatus === 'Eligible' && invoice.transmissionStatus === 'Not Sent' ? 'Ready to Send' : invoice.transmissionStatus, lastUpdatedAt: isoNow() }).where({ ID: invoice.ID }));
        if (!response.valid) await this.ensureException(invoice, 'Invoice validation failure', response.message, 'AR Specialist');
        await audit('CUSTOMER_INVOICE_VALIDATION','CustomerInvoice',invoice.ID,invoice.invoiceNumber,status,response.message); processed++;
      }
      return result('Customer invoice validation completed.', processed, invoices.length - processed);
    });

    this.on('transmitCustomerInvoices', async req => {
      const invoices = await loadInvoices(E.CustomerInvoices, idsFrom(req.data.invoiceIDs)); let processed = 0; let blocked = 0; const refs = [];
      for (const invoice of invoices) {
        if (invoice.eligibilityStatus !== 'Eligible' || invoice.validationStatus !== 'Valid' || ['Submitted','Delivered','Outcome Unknown'].includes(invoice.transmissionStatus)) { blocked++; refs.push({ invoiceNumber: invoice.invoiceNumber, status: 'Blocked', reason: 'Eligibility, validation, or prior provider acceptance prevents resubmission.' }); continue; }
        if (invoice.transmissionStatus === 'Rejected') { blocked++; refs.push({ invoiceNumber: invoice.invoiceNumber, status: 'Blocked', reason: 'Resolve provider rejection before resubmission.' }); continue; }
        const provider = await this.adapters.peppol.submitInvoice(invoice, this.demoScenario);
        const ref = provider.providerReference || invoice.providerReference;
        await db.run(UPDATE(E.CustomerInvoices).set({ transmissionStatus: provider.status, deliveryStatus: provider.status === 'Submitted' ? 'Pending' : provider.status, providerReference: ref, lastUpdatedAt: isoNow(), rejectionReason: provider.message || null }).where({ ID: invoice.ID }));
        await db.run(INSERT.into(E.TransmissionRecords).entries({ ID: cds.utils.uuid(), customerInvoice_ID: invoice.ID, providerReference: ref, correlationID: invoice.correlationID, idempotencyKey: invoice.idempotencyKey, status: provider.status, deliveryStatus: provider.status === 'Submitted' ? 'Pending' : provider.status, rejectionReason: provider.message || null, submittedAt: isoNow(), responseAt: isoNow() }));
        if (provider.outcome === 'unknown' || provider.outcome === 'rejected') await this.ensureException(invoice, provider.outcome === 'unknown' ? 'Unknown transmission outcome' : 'Provider rejection', provider.message, 'AR Specialist');
        await audit('PEPPOL_SUBMISSION','CustomerInvoice',invoice.ID,invoice.invoiceNumber,provider.status,provider.message || ref || 'Accepted by provider');
        refs.push({ invoiceNumber: invoice.invoiceNumber, status: provider.status, providerReference: ref }); processed++;
      }
      return result(`Provider submission completed: ${processed} accepted; ${blocked} blocked.`, processed, blocked, refs);
    });

    this.on('refreshTransmissionStatus', async req => {
      const invoices = await loadInvoices(E.CustomerInvoices, idsFrom(req.data.invoiceIDs)); let processed = 0;
      for (const invoice of invoices) {
        if (!invoice.providerReference || !['Submitted','Outcome Unknown'].includes(invoice.transmissionStatus)) continue;
        const transmission = await db.run(SELECT.one.from(E.TransmissionRecords).where({ customerInvoice_ID: invoice.ID }).orderBy('submittedAt desc'));
        if (!transmission) continue;
        const status = await this.adapters.peppol.getTransmissionStatus(transmission);
        if (invoice.transmissionStatus === 'Outcome Unknown' && status.status === 'Submitted') {
          await db.run(UPDATE(E.CustomerInvoices).set({ transmissionStatus: 'Submitted', deliveryStatus: status.deliveryStatus, lastUpdatedAt: isoNow() }).where({ ID: invoice.ID }));
          await db.run(UPDATE(E.TransmissionRecords).set({ status: 'Submitted', deliveryStatus: status.deliveryStatus, responseAt: isoNow() }).where({ ID: transmission.ID }));
        } else {
          await db.run(UPDATE(E.CustomerInvoices).set({ transmissionStatus: status.status, deliveryStatus: status.deliveryStatus, lastUpdatedAt: isoNow() }).where({ ID: invoice.ID }));
          await db.run(UPDATE(E.TransmissionRecords).set({ status: status.status, deliveryStatus: status.deliveryStatus, responseAt: isoNow() }).where({ ID: transmission.ID }));
        }
        await audit('PEPPOL_STATUS_REFRESH','CustomerInvoice',invoice.ID,invoice.invoiceNumber,status.status,status.deliveryStatus); processed++;
      }
      return result('Transmission and delivery acknowledgement statuses refreshed.', processed);
    });

    this.on('refreshPaymentStatus', async req => {
      const invoices = await loadInvoices(E.CustomerInvoices, idsFrom(req.data.invoiceIDs)); let processed = 0;
      for (const invoice of invoices) {
        const clearing = await this.adapters.sap.getPaymentStatus(invoice);
        const received = money(clearing.amountReceived); const outstanding = Math.max(0, money(Number(invoice.grossAmount) - received));
        const paymentStatus = outstanding === 0 ? 'Paid' : received > 0 ? 'Partially Paid' : invoice.dueDate < dateToday() ? 'Overdue' : 'Unpaid';
        await db.run(UPDATE(E.CustomerInvoices).set({ amountReceived: received.toFixed(2), outstandingAmount: outstanding.toFixed(2), paymentStatus, paymentDate: clearing.paymentDate || null, clearingDocument: clearing.clearingDocument || null, lastUpdatedAt: isoNow() }).where({ ID: invoice.ID }));
        if (received > 0 && !await db.run(SELECT.one.from(E.PaymentRecords).where({ customerInvoice_ID: invoice.ID, clearingDocument: clearing.clearingDocument }))) await db.run(INSERT.into(E.PaymentRecords).entries({ ID: cds.utils.uuid(), customerInvoice_ID: invoice.ID, clearingDocument: clearing.clearingDocument, amount: received.toFixed(2), clearingDate: clearing.paymentDate || dateToday(), source: 'Mock SAP S/4HANA AR' }));
        await audit('SAP_PAYMENT_STATUS_REFRESH','CustomerInvoice',invoice.ID,invoice.invoiceNumber,paymentStatus,`Cleared ${received.toFixed(2)} SGD; outstanding ${outstanding.toFixed(2)} SGD`); processed++;
      }
      return result('Payment status refreshed from simulated SAP accounts receivable clearing records.', processed);
    });

    this.on('reprocessCustomerFailures', async req => {
      const invoices = await loadInvoices(E.CustomerInvoices, idsFrom(req.data.invoiceIDs)); let processed = 0; let blocked = 0;
      for (const invoice of invoices) {
        if (invoice.transmissionStatus === 'Outcome Unknown' || invoice.transmissionStatus === 'Rejected' || invoice.transmissionStatus !== 'Transmission Failed' || invoice.eligibilityStatus !== 'Eligible' || invoice.validationStatus !== 'Valid') { blocked++; continue; }
        const response = await this.adapters.peppol.submitInvoice(invoice, 'success');
        if (response.outcome === 'success') {
          await db.run(UPDATE(E.CustomerInvoices).set({ transmissionStatus: 'Submitted', providerReference: response.providerReference, deliveryStatus: 'Pending', lastUpdatedAt: isoNow() }).where({ ID: invoice.ID }));
          await db.run(INSERT.into(E.TransmissionRecords).entries({ ID: cds.utils.uuid(), customerInvoice_ID: invoice.ID, providerReference: response.providerReference, correlationID: invoice.correlationID, idempotencyKey: invoice.idempotencyKey, status: 'Submitted', deliveryStatus: 'Pending', submittedAt: isoNow() })); processed++;
        } else blocked++;
        await audit('CUSTOMER_INVOICE_REPROCESS','CustomerInvoice',invoice.ID,invoice.invoiceNumber,response.status,response.message || '');
      }
      return result('Eligible customer transmission failures reprocessed.', processed, blocked);
    });

    this.on('verifyCustomers', async req => {
      const ids = idsFrom(req.data.customerIDs); const customers = ids.length ? await db.run(SELECT.from(E.Customers).where({ ID: { in: ids } })) : await db.run(SELECT.from(E.Customers)); let processed = 0;
      for (const customer of customers) {
        const response = await this.adapters.peppol.verifyParticipant(customer);
        await db.run(UPDATE(E.Customers).set({ registrationStatus: response.status, lastVerificationAt: isoNow() }).where({ ID: customer.ID }));
        await db.run(UPDATE(E.CustomerInvoices).set({ eligibilityStatus: response.status, lastUpdatedAt: isoNow() }).where({ customer_ID: customer.ID, transmissionStatus: 'Not Sent' }));
        await audit('CUSTOMER_PARTICIPANT_VERIFICATION','Customer',customer.ID,null,response.status,response.message); processed++;
      }
      return result('Customer Peppol verification completed.', processed);
    });

    this.on('retrieveSupplierInvoices', async () => {
      const response = await this.adapters.peppol.receiveSupplierInvoices();
      await audit('PEPPOL_INBOUND_RETRIEVAL','SupplierInvoice',null,null,'Success',`Retrieved ${response.invoices.length} mock messages; seeded supplier queue retained.`);
      return result('Incoming invoices refreshed from the simulated Peppol provider.', (await db.run(SELECT.from(E.SupplierInvoices))).length);
    });

    this.on('validateSupplierInvoices', async req => {
      const invoices = await loadInvoices(E.SupplierInvoices, idsFrom(req.data.invoiceIDs)); let processed = 0; let blocked = 0;
      for (const invoice of invoices) {
        const supplier = await db.run(SELECT.one.from(E.Suppliers).where({ ID: invoice.supplier_ID }));
        const duplicate = await db.run(SELECT.one.from(E.SupplierInvoices).where({ invoiceNumber: invoice.invoiceNumber, ID: { '!=': invoice.ID } }));
        const po = invoice.purchaseOrderNumber ? await db.run(SELECT.one.from(E.PurchaseOrders).where({ poNumber: invoice.purchaseOrderNumber, companyCode: invoice.companyCode })) : null;
        const invalid = Boolean(duplicate || invoice.duplicateOf || !supplier || supplier.mappingStatus === 'Missing Mapping' || (invoice.invoiceType === 'PO' && !po));
        const status = invalid ? 'Needs Review' : 'Valid';
        await db.run(UPDATE(E.SupplierInvoices).set({ validationStatus: status, lastUpdatedAt: isoNow() }).where({ ID: invoice.ID }));
        if (invalid) { blocked++; await this.ensureSupplierException(invoice, duplicate || invoice.duplicateOf ? 'Duplicate invoice' : !supplier || supplier.mappingStatus === 'Missing Mapping' ? 'Missing supplier master mapping' : 'Invalid purchase order reference', 'Review duplicate detection, supplier mapping, or PO reference.', 'AP Specialist'); } else processed++;
        await audit('SUPPLIER_INVOICE_VALIDATION','SupplierInvoice',invoice.ID,invoice.invoiceNumber,status,invalid ? 'Review required' : 'Supplier and PO checks passed');
      }
      return result('Supplier invoice validation completed.', processed, blocked);
    });

    this.on('routeSupplierInvoices', async req => {
      const invoices = await loadInvoices(E.SupplierInvoices, idsFrom(req.data.invoiceIDs)); const override = req.data.destination; let processed = 0; let blocked = 0; const refs = [];
      for (const invoice of invoices) {
        if (!['Esker','SAP S/4HANA'].includes(override || invoice.recommendedDestination)) { blocked++; continue; }
        if (['Submitted','Processed','Parked'].includes(invoice.processingStatus) || invoice.confirmedDestination) { blocked++; refs.push({ invoiceNumber: invoice.invoiceNumber, status: 'Blocked', reason: 'Invoice has already been routed; destination is exclusive.' }); continue; }
        if (invoice.processingStatus === 'Exception' || invoice.validationStatus !== 'Valid' || invoice.duplicateOf) { blocked++; refs.push({ invoiceNumber: invoice.invoiceNumber, status: 'Blocked', reason: 'Resolve validation or duplicate exception before routing.' }); continue; }
        const routingRule = await db.run(SELECT.one.from(E.BusinessRules).where({ companyCode: invoice.companyCode, enabled: true }).orderBy('priority asc'));
        const destination = override || routingRule?.destination || invoice.recommendedDestination;
        const response = destination === 'Esker' ? await this.adapters.esker.submitSupplierInvoice(invoice) : await this.adapters.sap.parkSupplierInvoice(invoice);
        const status = response.status;
        await db.run(UPDATE(E.SupplierInvoices).set({ confirmedDestination: destination, processingStatus: status, eskerReference: destination === 'Esker' ? response.reference : null, sapInvoiceReference: destination === 'SAP S/4HANA' ? response.reference : null, lastUpdatedAt: isoNow() }).where({ ID: invoice.ID }));
        await db.run(INSERT.into(E.ProcessingRecords).entries({ ID: cds.utils.uuid(), supplierInvoice_ID: invoice.ID, destination, reference: response.reference, status, submittedAt: isoNow(), responseAt: isoNow(), message: response.message || 'Simulated downstream acknowledgement' }));
        if (response.outcome !== 'success') await this.ensureSupplierException(invoice, destination === 'Esker' ? 'Esker processing failure' : 'SAP processing failure', response.message, 'AP Specialist');
        await audit('SUPPLIER_INVOICE_ROUTING','SupplierInvoice',invoice.ID,invoice.invoiceNumber,status,`${destination}: ${response.reference || ''}`);
        refs.push({ invoiceNumber: invoice.invoiceNumber, destination, status, reference: response.reference }); response.outcome === 'success' ? processed++ : blocked++;
      }
      return result(`Supplier invoice routing completed: ${processed} accepted; ${blocked} blocked or failed.`, processed, blocked, refs);
    });

    this.on('refreshSupplierProcessingStatus', async req => {
      const invoices = await loadInvoices(E.SupplierInvoices, idsFrom(req.data.invoiceIDs)); let processed = 0;
      for (const invoice of invoices) {
        if (!invoice.confirmedDestination) continue;
        const record = await db.run(SELECT.one.from(E.ProcessingRecords).where({ supplierInvoice_ID: invoice.ID }).orderBy('submittedAt desc'));
        if (!record) continue;
        const response = record.destination === 'Esker' ? await this.adapters.esker.getProcessingStatus(record) : await this.adapters.sap.getSupplierInvoiceStatus(record);
        await db.run(UPDATE(E.SupplierInvoices).set({ processingStatus: response.status, lastUpdatedAt: isoNow() }).where({ ID: invoice.ID }));
        await db.run(UPDATE(E.ProcessingRecords).set({ status: response.status, responseAt: isoNow() }).where({ ID: record.ID }));
        await audit('SUPPLIER_PROCESSING_STATUS_REFRESH','SupplierInvoice',invoice.ID,invoice.invoiceNumber,response.status,invoice.confirmedDestination); processed++;
      }
      return result('Supplier processing status refreshed.', processed);
    });

    this.on('reprocessSupplierFailures', async req => {
      const invoices = await loadInvoices(E.SupplierInvoices, idsFrom(req.data.invoiceIDs)); let processed = 0; let blocked = 0;
      for (const invoice of invoices) {
        if (invoice.processingStatus !== 'Failed' || !invoice.confirmedDestination || invoice.duplicateOf || invoice.validationStatus !== 'Valid') { blocked++; continue; }
        await db.run(UPDATE(E.SupplierInvoices).set({ confirmedDestination: null, processingStatus: 'Pending' }).where({ ID: invoice.ID }));
        const response = invoice.confirmedDestination === 'Esker' ? await this.adapters.esker.submitSupplierInvoice({ ...invoice, demoScenario: 'success' }) : await this.adapters.sap.parkSupplierInvoice({ ...invoice, demoScenario: 'success' });
        await db.run(UPDATE(E.SupplierInvoices).set({ confirmedDestination: invoice.confirmedDestination, processingStatus: response.status, lastUpdatedAt: isoNow() }).where({ ID: invoice.ID }));
        await db.run(INSERT.into(E.ProcessingRecords).entries({ ID: cds.utils.uuid(), supplierInvoice_ID: invoice.ID, destination: invoice.confirmedDestination, reference: response.reference, status: response.status, submittedAt: isoNow(), responseAt: isoNow() }));
        await audit('SUPPLIER_INVOICE_REPROCESS','SupplierInvoice',invoice.ID,invoice.invoiceNumber,response.status,'Eligible failed invoice reprocessed.'); processed++;
      }
      return result('Eligible failed supplier invoices reprocessed.', processed, blocked);
    });

    this.on('markExceptionHandled', async req => {
      const { exceptionID, remarks } = req.data;
      if (!remarks?.trim()) return req.error(400, 'Remarks are mandatory for manual exception handling.');
      const exception = await db.run(SELECT.one.from(E.ExceptionRecords).where({ ID: exceptionID }));
      if (!exception) return req.error(404, 'Exception not found.');
      await db.run(UPDATE(E.ExceptionRecords).set({ currentStatus: 'Manually Handled', manualRemarks: remarks.trim() }).where({ ID: exceptionID }));
      await audit('EXCEPTION_MANUALLY_HANDLED','ExceptionRecord',exceptionID,exception.invoiceNumber,'Success',remarks.trim());
      return result('Exception marked as manually handled with audit remarks.', 1);
    });

    this.on('revalidateException', async req => {
      const exception = await db.run(SELECT.one.from(E.ExceptionRecords).where({ ID: req.data.exceptionID }));
      if (!exception) return req.error(404, 'Exception not found.');
      if (exception.customerInvoice_ID) {
        const inv = await db.run(SELECT.one.from(E.CustomerInvoices).where({ ID: exception.customerInvoice_ID }));
        const valid = await this.adapters.peppol.validateInvoicePayload(inv);
        if (valid.valid) await db.run(UPDATE(E.ExceptionRecords).set({ currentStatus: 'Resolved' }).where({ ID: exception.ID }));
        await audit('EXCEPTION_REVALIDATED','ExceptionRecord',exception.ID,exception.invoiceNumber,valid.valid ? 'Resolved' : 'Open',valid.message);
        return result(valid.message, valid.valid ? 1 : 0, valid.valid ? 0 : 1);
      }
      const inv = await db.run(SELECT.one.from(E.SupplierInvoices).where({ ID: exception.supplierInvoice_ID }));
      const supplier = inv ? await db.run(SELECT.one.from(E.Suppliers).where({ ID: inv.supplier_ID })) : null;
      const canResolve = Boolean(inv && supplier?.mappingStatus === 'Mapped' && !inv.duplicateOf && (inv.invoiceType !== 'PO' || await db.run(SELECT.one.from(E.PurchaseOrders).where({ poNumber: inv.purchaseOrderNumber }))));
      if (canResolve) await db.run(UPDATE(E.ExceptionRecords).set({ currentStatus: 'Resolved' }).where({ ID: exception.ID }));
      await audit('EXCEPTION_REVALIDATED','ExceptionRecord',exception.ID,exception.invoiceNumber,canResolve ? 'Resolved' : 'Open','Supplier data and PO revalidated.');
      return result(canResolve ? 'Supplier invoice checks now pass.' : 'Exception remains open; correct supplier or PO data first.', canResolve ? 1 : 0, canResolve ? 0 : 1);
    });

    this.on('setDemoScenario', async req => {
      const allowed = ['success','provider-rejection','connectivity-failure'];
      if (!allowed.includes(req.data.scenario)) return req.error(400, `Scenario must be one of: ${allowed.join(', ')}.`);
      this.demoScenario = req.data.scenario;
      await db.run(UPDATE(E.DemoConfiguration).set({ configValue: this.demoScenario }).where({ configKey: 'providerScenario' }));
      await audit('DEMO_SCENARIO_CHANGED','DemoConfiguration',null,null,'Success',`Provider scenario set to ${this.demoScenario}`);
      return result(`Provider scenario set to ${this.demoScenario}.`, 1);
    });

    this.on('simulatePayment', async req => {
      const invoice = await db.run(SELECT.one.from(E.CustomerInvoices).where({ ID: req.data.invoiceID }));
      if (!invoice) return req.error(404, 'Customer invoice not found.');
      const clearing = { ID: cds.utils.uuid(), customerInvoice_ID: invoice.ID, clearingDocument: `CLR-DEMO-${invoice.invoiceNumber}`, amount: invoice.grossAmount, clearingDate: dateToday(), source: 'Mock SAP S/4HANA AR' };
      await db.run(INSERT.into(E.PaymentRecords).entries(clearing));
      await db.run(UPDATE(E.CustomerInvoices).set({ demoPaymentAmount: invoice.grossAmount, demoClearingDocument: clearing.clearingDocument, demoPaymentDate: dateToday(), lastUpdatedAt: isoNow() }).where({ ID: invoice.ID }));
      await audit('PAYMENT_RECEIPT_SIMULATED','CustomerInvoice',invoice.ID,invoice.invoiceNumber,'Success',`Simulated SAP clearing document ${clearing.clearingDocument}`);
      return result('Payment receipt staged in the mock SAP clearing records. Refresh payment status to apply it.', 1);
    });

    this.on('simulateIncomingInvoices', async () => {
      const supplier = await db.run(SELECT.one.from(E.Suppliers).orderBy('supplierNumber'));
      const invoiceNumber = `SUP-${Date.now().toString().slice(-8)}`;
      const net = 2400; const tax = 216; const id = cds.utils.uuid();
      await db.run(INSERT.into(E.SupplierInvoices).entries({ ID: id, invoiceNumber, supplier_ID: supplier.ID, buyerLegalEntity: 'Mark9 Singapore Holdings Pte. Ltd.', companyCode: '1000', invoiceDate: dateToday(), receivedAt: isoNow(), invoiceType: 'Non-PO', currency: 'SGD', netAmount: net.toFixed(2), taxAmount: tax.toFixed(2), grossAmount: (net + tax).toFixed(2), validationStatus: 'Not Validated', recommendedDestination: 'Esker', processingStatus: 'Pending', peppolMessageReference: `MSG-${invoiceNumber}`, correlationID: `COR-${invoiceNumber}`, idempotencyKey: `IN-${invoiceNumber}`, payload: `<Invoice><ID>${invoiceNumber}</ID><LegalNote>Fictional demo payload; not certified.</LegalNote></Invoice>`, lastUpdatedAt: isoNow() }));
      await audit('INBOUND_INVOICE_SIMULATED','SupplierInvoice',id,invoiceNumber,'Success','New fictional Peppol supplier invoice received.');
      return result(`Simulated incoming supplier invoice ${invoiceNumber}.`, 1, 0, [{ invoiceNumber, id }]);
    });

    this.on('resetDemoData', async () => {
      const order = [E.AuditLogs,E.IntegrationEvents,E.InvoiceAttachments,E.EligibilityChecks,E.PaymentRecords,E.TransmissionRecords,E.ProcessingRecords,E.ExceptionRecords,E.CustomerInvoiceItems,E.SupplierInvoiceItems,E.CustomerInvoices,E.SupplierInvoices,E.PurchaseOrders,E.BusinessRules,E.DemoConfiguration,E.PeppolParticipants,E.Customers,E.Suppliers,E.Companies];
      for (const entity of order) await db.run(DELETE.from(entity));
      this.demoScenario = 'success'; await seedDemoData(db);
      await audit('DEMO_DATA_RESET','DemoConfiguration',null,null,'Success','Fictional demonstration data reset and reseeded.');
      return result('Demo data reset to its original fictional baseline.', 1);
    });

    this.on('updateBusinessRule', async req => {
      const rule = await db.run(SELECT.one.from(E.BusinessRules).where({ ID: req.data.ruleID }));
      if (!rule) return req.error(404, 'Business rule not found.');
      const patch = { enabled: req.data.enabled };
      if (req.data.destination) {
        if (!['Esker','SAP S/4HANA'].includes(req.data.destination)) return req.error(400, 'Destination must be Esker or SAP S/4HANA.');
        patch.destination = req.data.destination;
      }
      await db.run(UPDATE(E.BusinessRules).set(patch).where({ ID: rule.ID }));
      await audit('BUSINESS_RULE_UPDATED','BusinessRule',rule.ID,null,'Success',JSON.stringify(patch));
      return result('Business rule configuration updated.', 1);
    });

    this.ensureException = async (invoice, category, message, role) => {
      const exists = await db.run(SELECT.one.from(E.ExceptionRecords).where({ customerInvoice_ID: invoice.ID, category, currentStatus: 'Open' }));
      if (!exists) await db.run(INSERT.into(E.ExceptionRecords).entries({ ID: cds.utils.uuid(), customerInvoice_ID: invoice.ID, invoiceNumber: invoice.invoiceNumber, businessPartner: 'Customer', direction: 'Outbound', category, errorDescription: message || category, recommendation: 'Review source data and resolve the exception before retrying.', responsibleRole: role, failedAt: isoNow(), retryHistory: 0, currentStatus: 'Open' }));
    };
    this.ensureSupplierException = async (invoice, category, message, role) => {
      const exists = await db.run(SELECT.one.from(E.ExceptionRecords).where({ supplierInvoice_ID: invoice.ID, category, currentStatus: 'Open' }));
      if (!exists) await db.run(INSERT.into(E.ExceptionRecords).entries({ ID: cds.utils.uuid(), supplierInvoice_ID: invoice.ID, invoiceNumber: invoice.invoiceNumber, businessPartner: 'Supplier', direction: 'Inbound', category, errorDescription: message || category, recommendation: 'Review supplier master, duplicate, PO, or destination data before retrying.', responsibleRole: role, failedAt: isoNow(), retryHistory: 0, currentStatus: 'Open' }));
    };
    return this;
  }
}
