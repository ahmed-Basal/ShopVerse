// Composition Root — the single place that constructs concrete adapters,
// injects ports into use-cases, and wires all 7 Modular Monolith modules.

const { createToken } = require("../../utils/createToken");
const { validateAndCalculateCoupon } = require("../../services/couponService");

// Module 1: Tenancy
const { createTenantRepository } = require("../modules/tenancy/infrastructure/tenantRepository");
const { createTenancyUseCases } = require("../modules/tenancy/application/tenancyUseCases");
const { createTenantRouter } = require("../modules/tenancy/interface/tenantRouter");
const { createTenancyApi } = require("../modules/tenancy/api");

// Module 2: Billing (Dual Stripe SaaS Subscriptions)
const {
  createBillingRepository,
  createStripeBillingGateway,
} = require("../modules/billing/infrastructure/billingRepository");
const { createBillingUseCases } = require("../modules/billing/application/billingUseCases");
const { createBillingRouter } = require("../modules/billing/interface/billingRouter");
const { createBillingApi } = require("../modules/billing/api");

// Module 3: Identity
const { createIdentityRepository } = require("../modules/identity/infrastructure/identityRepository");
const { createIdentityUseCases } = require("../modules/identity/application/identityUseCases");
const { createIdentityMiddlewares } = require("../modules/identity/interface/identityMiddlewares");
const { createIdentityApi } = require("../modules/identity/api");

// Module 4: Organizations (B2B Workspaces)
const { createOrgRepository } = require("../modules/organizations/infrastructure/orgRepository");
const { createOrgUseCases } = require("../modules/organizations/application/orgUseCases");
const { createOrgRouter } = require("../modules/organizations/interface/orgRouter");
const { createOrganizationsApi } = require("../modules/organizations/api");

// Module 5: Catalog
const { createCatalogRepository } = require("../modules/catalog/infrastructure/catalogRepository");
const { createCatalogUseCases } = require("../modules/catalog/application/catalogUseCases");
const { createCatalogGuards } = require("../modules/catalog/interface/catalogGuards");
const { createCatalogApi } = require("../modules/catalog/api");

// Module 6: Commerce (Inventory Reservations + Hardened Stripe Webhooks)
const {
  createCommerceRepository,
  createStripeCommerceGateway,
} = require("../modules/commerce/infrastructure/commerceRepository");
const { createCommerceUseCases } = require("../modules/commerce/application/commerceUseCases");
const {
  createStripeWebhookHandler,
  createCommerceRouter,
} = require("../modules/commerce/interface/commerceRouter");
const { createCommerceApi } = require("../modules/commerce/api");

// Module 7: Governance
const { createGovernanceRepository } = require("../modules/governance/infrastructure/governanceRepository");
const { createGovernanceUseCases } = require("../modules/governance/application/governanceUseCases");
const { createGovernanceRouter } = require("../modules/governance/interface/governanceRouter");
const { createGovernanceApi } = require("../modules/governance/api");

let containerInstance = null;

function createContainer({ protect, postOrderNotifier } = {}) {
  // 1. Tenancy
  const tenantRepo = createTenantRepository();
  const tenancyUseCases = createTenancyUseCases({ repo: tenantRepo, tokenIssuer: createToken });
  const tenancyApi = createTenancyApi(tenancyUseCases);

  // 2. Identity
  const identityRepo = createIdentityRepository();
  const identityUseCases = createIdentityUseCases({ repo: identityRepo });
  const identityMiddlewares = createIdentityMiddlewares(identityUseCases);
  const identityApi = createIdentityApi(identityUseCases);

  // 3. Billing
  const billingRepo = createBillingRepository();
  const stripeBillingGateway = createStripeBillingGateway();
  const billingUseCases = createBillingUseCases({
    repo: billingRepo,
    stripeGateway: stripeBillingGateway,
  });
  const billingApi = createBillingApi(billingUseCases);

  // 4. Organizations (B2B)
  const orgRepo = createOrgRepository();
  const orgUseCases = createOrgUseCases({ repo: orgRepo, tenancyApi });
  const organizationsApi = createOrganizationsApi(orgUseCases);

  // 5. Catalog
  const catalogRepo = createCatalogRepository();
  const catalogUseCases = createCatalogUseCases({ repo: catalogRepo, tenancyApi });
  const catalogGuards = createCatalogGuards(catalogUseCases);
  const catalogApi = createCatalogApi(catalogUseCases);

  // 6. Commerce
  const commerceRepo = createCommerceRepository();
  const stripeCommerceGateway = createStripeCommerceGateway();
  const commerceUseCases = createCommerceUseCases({
    repo: commerceRepo,
    stripeGateway: stripeCommerceGateway,
    billingApi,
    organizationsApi,
    tenancyApi,
    couponEvaluator: validateAndCalculateCoupon,
    postOrderNotifier,
  });
  const commerceApi = createCommerceApi(commerceUseCases);

  // 7. Governance
  const governanceRepo = createGovernanceRepository();
  const governanceUseCases = createGovernanceUseCases({ repo: governanceRepo });
  const governanceApi = createGovernanceApi(governanceUseCases);

  const authGuards = {
    protect,
    requireStoreAdmin: identityMiddlewares.requireStoreAdmin,
  };

  containerInstance = {
    apis: {
      tenancy: tenancyApi,
      identity: identityApi,
      billing: billingApi,
      organizations: organizationsApi,
      catalog: catalogApi,
      commerce: commerceApi,
      governance: governanceApi,
    },
    guards: {
      requireStoreAdmin: identityMiddlewares.requireStoreAdmin,
      enforceProductQuota: catalogGuards.enforceProductQuota,
    },
    routers: {
      tenants: createTenantRouter(tenancyUseCases, authGuards),
      billing: createBillingRouter(billingUseCases, authGuards),
      organizations: createOrgRouter(orgUseCases, authGuards),
      commerce: createCommerceRouter(commerceUseCases, authGuards),
      governance: createGovernanceRouter(governanceUseCases, authGuards),
    },
    webhooks: {
      stripe: createStripeWebhookHandler(commerceUseCases),
    },
  };

  return containerInstance;
}

function getContainer() {
  return containerInstance;
}

module.exports = { createContainer, getContainer };
