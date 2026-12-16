'use strict';

const { registerSaasBillingRoutes } = require('./saas-billing-routes');
const { registerResellerRoutes } = require('./reseller-routes');
const { registerHubCockpitRoutes } = require('./hub-cockpit-routes');
const { registerHealthBackupRoutes } = require('./health-backup-routes');
const { registerTpeRoutes } = require('./tpe-routes');
const { registerInventoryRoutes } = require('./inventory-routes');
const { registerDeliveryRoutes } = require('./delivery-routes');
const { registerDeviceAuthRoutes } = require('./device-auth-routes');
const { registerSuperAdminTenantsRoutes } = require('./super-admin-tenants-routes');
const { registerPaymentsStripeRoutes } = require('./payments-stripe-routes');
const { registerMarketingLoyaltyRoutes } = require('./marketing-loyalty-routes');
const { registerPosFinanceRoutes } = require('./pos-finance-routes');
const { registerTenantCatalogConfigRoutes } = require('./tenant-catalog-config-routes');
const { registerOrdersKdsRoutes } = require('./orders-kds-routes');
const { registerOpeningChecklistRoutes } = require('./opening-checklist-routes');
const { registerDemoRoutes } = require('./demo-routes');

function registerModularRoutes(app, deps) {
  registerTenantCatalogConfigRoutes(app, deps);
  registerOrdersKdsRoutes(app, deps);
  registerOpeningChecklistRoutes(app, deps);
  registerDemoRoutes(app, deps);
  registerSuperAdminTenantsRoutes(app, deps);
  registerPaymentsStripeRoutes(app, deps);
  registerMarketingLoyaltyRoutes(app, deps);
  registerPosFinanceRoutes(app, deps);
  registerSaasBillingRoutes(app, deps);
  registerResellerRoutes(app, deps);
  registerHubCockpitRoutes(app, deps);
  registerHealthBackupRoutes(app, deps);
  registerTpeRoutes(app, deps);
  registerInventoryRoutes(app, deps);
  registerDeliveryRoutes(app, deps);
  registerDeviceAuthRoutes(app, deps);
}

module.exports = {
  registerModularRoutes,
  registerTenantCatalogConfigRoutes,
  registerOrdersKdsRoutes,
  registerSuperAdminTenantsRoutes,
  registerPaymentsStripeRoutes,
  registerMarketingLoyaltyRoutes,
  registerPosFinanceRoutes,
  registerSaasBillingRoutes,
  registerResellerRoutes,
  registerHubCockpitRoutes,
  registerHealthBackupRoutes,
  registerTpeRoutes,
  registerInventoryRoutes,
  registerDeliveryRoutes,
  registerDeviceAuthRoutes,
  registerOpeningChecklistRoutes,
  registerDemoRoutes
};
