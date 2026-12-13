const express = require("express");
const {
  addAddress,
  removeAddress,
  getLoggedUserAddresses,
  updateAddress,
} = require("../services/addressService");
const {
  addressBodyValidator,
  addressIdValidator,
} = require("../utils/validators/addressValidator");
const authService = require("../services/authService");

const router = express.Router();

router.use(
  authService.protectOrApiKey,
  authService.allowedTo("user", "admin", "manager")
);

router.route("/").post(addressBodyValidator, addAddress).get(getLoggedUserAddresses);
router
  .route("/:addressId")
  .put(addressIdValidator, addressBodyValidator, updateAddress)
  .delete(addressIdValidator, removeAddress);

module.exports = router;
