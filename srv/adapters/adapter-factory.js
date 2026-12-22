import { SapMockAdapter } from './sap/sap-mock-adapter.js';
import { PeppolMockAdapter } from './peppol/peppol-mock-adapter.js';
import { EskerMockAdapter } from './esker/esker-mock-adapter.js';
import { RuleBasedAiAdapter } from './ai/rule-based-ai-adapter.js';

// Adapter seam for future provider implementations; demo always selects offline mocks.
export function createAdapters() {
  return {
    sap: new SapMockAdapter(),
    peppol: new PeppolMockAdapter(),
    esker: new EskerMockAdapter(),
    ai: new RuleBasedAiAdapter(),
  };
}
