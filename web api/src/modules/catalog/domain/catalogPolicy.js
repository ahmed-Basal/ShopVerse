const { DomainError } = require("../../../shared/kernel/domainError");

function validateProductPricing({ price, priceAfterDiscount, quantity }) {
  if (Number(price) <= 0) {
    throw new DomainError("Product price must be greater than zero", 400, "INVALID_PRICE");
  }
  if (
    priceAfterDiscount !== undefined &&
    priceAfterDiscount !== null &&
    Number(priceAfterDiscount) >= Number(price)
  ) {
    throw new DomainError(
      "Discounted price must be lower than regular price",
      400,
      "INVALID_DISCOUNT_PRICE"
    );
  }
  if (Number(quantity) < 0) {
    throw new DomainError("Quantity cannot be negative", 400, "INVALID_QUANTITY");
  }
}

module.exports = { validateProductPricing };
