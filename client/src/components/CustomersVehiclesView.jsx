import { useState } from "react";
import { number } from "../utils/finance";
import { CommonTable, Field, Modal, Search, SelectField } from "./UI";

const VEHICLE_TYPES = ["Car", "Bike / Motorcycle", "SUV / Jeep", "Pickup / Van", "Truck / Bus", "Tractor", "Other"];

export function CustomersVehiclesView({
  customers,
  setCustomers,
  vehicles,
  setVehicles,
  settings,
  canDelete,
  onLogActivity,
  makeId,
  flash
}) {
  const opt = settings?.optionalFields || {};
  const showVehicles = opt.vehicleManagement !== false;
  const showMeter = Boolean(opt.meterReading);
  const showNextOil = Boolean(opt.nextOilChange);

  const [search, setSearch] = useState("");
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [custForm, setCustForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    notes: ""
  });

  // Inline initial vehicle while creating customer
  const [initVeh, setInitVeh] = useState({
    make: "",
    model: "",
    type: "Car",
    reg: "",
    mileage: "",
    next: ""
  });

  // Modal to add/edit vehicle for an existing customer
  const [vehModalCustomer, setVehModalCustomer] = useState(null);
  const [editingVehicle, setEditingVehicle] = useState(null);
  const [vehForm, setVehForm] = useState({
    make: "",
    model: "",
    type: "Car",
    reg: "",
    mileage: "",
    next: ""
  });

  const getCustomerVehicles = (customer) =>
    vehicles.filter(
      (v) =>
        (v.customerId && String(v.customerId) === String(customer.id)) ||
        (!v.customerId &&
          v.owner &&
          customer.name &&
          v.owner.trim().toLowerCase() === customer.name.trim().toLowerCase())
    );

  const saveCustomer = () => {
    const name = custForm.name.trim();
    const phone = custForm.phone.trim();
    if (!name || !phone) {
      return flash("Customer Name and Phone Number are required.");
    }

    // Duplicate phone / name check
    const duplicate = customers.find(
      (c) =>
        c.id !== editingCustomer?.id &&
        ((phone && c.phone?.trim() === phone) ||
          (c.name?.trim().toLowerCase() === name.toLowerCase() && c.phone?.trim() === phone))
    );
    if (duplicate) {
      return flash(`A customer with phone "${phone}" already exists (${duplicate.name}). Please edit the existing record instead.`);
    }

    if (editingCustomer) {
      setCustomers((old) =>
        old.map((c) =>
          c.id === editingCustomer.id
            ? {
                ...c,
                name,
                phone,
                email: custForm.email.trim(),
                address: custForm.address.trim(),
                notes: custForm.notes.trim()
              }
            : c
        )
      );
      // Sync owner name on linked vehicles
      setVehicles((old) =>
        old.map((v) =>
          String(v.customerId) === String(editingCustomer.id)
            ? { ...v, owner: name }
            : v
        )
      );
      setEditingCustomer(null);
      setCustForm({ name: "", phone: "", email: "", address: "", notes: "" });
      flash("Customer updated.");
      return;
    }

    const custId = makeId("cust");
    const newCust = {
      id: custId,
      client_id: custId,
      name,
      phone,
      email: custForm.email.trim(),
      address: custForm.address.trim(),
      notes: custForm.notes.trim()
    };
    setCustomers((old) => [newCust, ...old]);

    if (showVehicles && initVeh.reg.trim()) {
      const vehId = makeId("veh");
      setVehicles((old) => [
        {
          id: vehId,
          client_id: vehId,
          customerId: custId,
          customer_client_id: custId,
          owner: name,
          make: initVeh.make.trim(),
          company: initVeh.make.trim(),
          model: initVeh.model.trim(),
          type: initVeh.type || "Car",
          reg: initVeh.reg.trim().toUpperCase(),
          mileage: number(initVeh.mileage),
          next: number(initVeh.next)
        },
        ...old
      ]);
    }

    onLogActivity?.({
      activityType: "New Customer",
      recordType: "customer",
      recordId: custId,
      recordNumber: phone,
      amount: 0,
      description: `Added customer ${name}`
    });

    setCustForm({ name: "", phone: "", email: "", address: "", notes: "" });
    setInitVeh({ make: "", model: "", type: "Car", reg: "", mileage: "", next: "" });
    flash("Customer saved successfully.");
  };

  const openAddVehicleModal = (customer) => {
    setVehModalCustomer(customer);
    setEditingVehicle(null);
    setVehForm({ make: "", model: "", type: "Car", reg: "", mileage: "", next: "" });
  };

  const openEditVehicleModal = (customer, vehicle) => {
    setVehModalCustomer(customer);
    setEditingVehicle(vehicle);
    setVehForm({
      make: vehicle.make || vehicle.company || "",
      model: vehicle.model || "",
      type: vehicle.type || "Car",
      reg: vehicle.reg || "",
      mileage: vehicle.mileage ?? "",
      next: vehicle.next ?? ""
    });
  };

  const saveVehicle = (e) => {
    e.preventDefault();
    if (!vehModalCustomer) return;
    const reg = vehForm.reg.trim().toUpperCase();
    if (!reg) return flash("Vehicle Registration Number is required.");

    if (editingVehicle) {
      setVehicles((old) =>
        old.map((v) =>
          v.id === editingVehicle.id
            ? {
                ...v,
                customerId: vehModalCustomer.id,
                customer_client_id: vehModalCustomer.client_id || vehModalCustomer.id,
                owner: vehModalCustomer.name,
                make: vehForm.make.trim(),
                company: vehForm.make.trim(),
                model: vehForm.model.trim(),
                type: vehForm.type || "Car",
                reg,
                mileage: number(vehForm.mileage),
                next: number(vehForm.next)
              }
            : v
        )
      );
      flash("Vehicle updated.");
    } else {
      const vehId = makeId("veh");
      setVehicles((old) => [
        {
          id: vehId,
          client_id: vehId,
          customerId: vehModalCustomer.id,
          customer_client_id: vehModalCustomer.client_id || vehModalCustomer.id,
          owner: vehModalCustomer.name,
          make: vehForm.make.trim(),
          company: vehForm.make.trim(),
          model: vehForm.model.trim(),
          type: vehForm.type || "Car",
          reg,
          mileage: number(vehForm.mileage),
          next: number(vehForm.next)
        },
        ...old
      ]);
      flash(`Vehicle ${reg} added to ${vehModalCustomer.name}.`);
    }
    setVehModalCustomer(null);
    setEditingVehicle(null);
  };

  const q = search.trim().toLowerCase();
  const filteredCustomers = customers.filter((c) => {
    if (!q) return true;
    const custMatch = [c.name, c.phone, c.email, c.address, c.notes]
      .some((f) => String(f || "").toLowerCase().includes(q));
    const vehMatch = getCustomerVehicles(c).some((v) =>
      [v.reg, v.make, v.company, v.model, v.type]
        .some((f) => String(f || "").toLowerCase().includes(q))
    );
    return custMatch || vehMatch;
  });

  return (
    <>
      <div className="form-panel">
        <div className="panel-head">
          <div>
            <h3>{editingCustomer ? `Edit Customer: ${editingCustomer.name}` : "Add Customer & Vehicle"}</h3>
            <p>Manage customers and attach multiple vehicles per customer in one place.</p>
          </div>
          {editingCustomer && (
            <button
              type="button"
              className="btn outline small"
              onClick={() => {
                setEditingCustomer(null);
                setCustForm({ name: "", phone: "", email: "", address: "", notes: "" });
              }}
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="form-grid">
          <Field
            label="Customer Name *"
            value={custForm.name}
            onChange={(v) => setCustForm({ ...custForm, name: v })}
            placeholder="Full name"
          />
          <Field
            label="Phone Number *"
            value={custForm.phone}
            onChange={(v) => setCustForm({ ...custForm, phone: v })}
            placeholder="03xx-xxxxxxx"
          />
          <Field
            label="Email (Optional)"
            value={custForm.email}
            onChange={(v) => setCustForm({ ...custForm, email: v })}
          />
          <Field
            label="Address (Optional)"
            value={custForm.address}
            onChange={(v) => setCustForm({ ...custForm, address: v })}
          />
          <Field
            label="Notes"
            value={custForm.notes}
            onChange={(v) => setCustForm({ ...custForm, notes: v })}
            placeholder="Customer preferences or remarks"
          />
        </div>

        {showVehicles && !editingCustomer && (
          <>
            <h3 className="subheading">Initial Vehicle (Optional — you can add more anytime)</h3>
            <div className="form-grid">
              <Field
                label="Registration Number"
                value={initVeh.reg}
                onChange={(v) => setInitVeh({ ...initVeh, reg: v })}
                placeholder="e.g. LEA-2024"
              />
              <Field
                label="Vehicle Make"
                value={initVeh.make}
                onChange={(v) => setInitVeh({ ...initVeh, make: v })}
                placeholder="e.g. Toyota / Honda / Suzuki"
              />
              <Field
                label="Vehicle Model"
                value={initVeh.model}
                onChange={(v) => setInitVeh({ ...initVeh, model: v })}
                placeholder="e.g. Corolla / Civic / Alto"
              />
              <SelectField
                label="Vehicle Type"
                value={initVeh.type}
                allowEmpty={false}
                onChange={(v) => setInitVeh({ ...initVeh, type: v })}
                options={VEHICLE_TYPES}
              />
              {showMeter && (
                <Field
                  label="Meter Reading (km)"
                  type="number"
                  value={initVeh.mileage}
                  onChange={(v) => setInitVeh({ ...initVeh, mileage: v })}
                />
              )}
              {showNextOil && (
                <Field
                  label="Next Oil Change (km)"
                  type="number"
                  value={initVeh.next}
                  onChange={(v) => setInitVeh({ ...initVeh, next: v })}
                />
              )}
            </div>
          </>
        )}

        <button type="button" className="btn primary" onClick={saveCustomer}>
          {editingCustomer ? "Update Customer" : "Save Customer"}
        </button>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Customers & Registered Vehicles ({filteredCustomers.length})</h3>
            <p>Search by customer name, phone, or vehicle registration number</p>
          </div>
          <Search
            value={search}
            setValue={setSearch}
            placeholder="Search name, phone or reg..."
          />
        </div>

        <CommonTable
          headers={[
            "Customer",
            "Phone",
            "Address / Notes",
            ...(showVehicles ? ["Vehicles"] : []),
            "Actions"
          ]}
          rows={filteredCustomers}
          renderRow={(c) => {
            const cVehicles = getCustomerVehicles(c);
            return (
              <tr key={c.id}>
                <td>
                  <div className="strong">{c.name}</div>
                  {c.email && <div className="muted">{c.email}</div>}
                </td>
                <td>{c.phone}</td>
                <td>
                  <div>{c.address || "-"}</div>
                  {c.notes && <div className="muted">{c.notes}</div>}
                </td>
                {showVehicles && (
                  <td style={{ whiteSpace: "normal", minWidth: 240 }}>
                    {cVehicles.length === 0 ? (
                      <span className="muted">No vehicles</span>
                    ) : (
                      <div className="vehicle-chips">
                        {cVehicles.map((v) => (
                          <div key={v.id} className="vehicle-chip">
                            <div>
                              <b>{v.reg}</b> · {[v.make || v.company, v.model, v.type].filter(Boolean).join(" ")}
                              {(showMeter && v.mileage) || (showNextOil && v.next) ? (
                                <div className="muted">
                                  {showMeter && v.mileage ? `Meter: ${v.mileage} km ` : ""}
                                  {showNextOil && v.next ? `· Next Oil: ${v.next} km` : ""}
                                </div>
                              ) : null}
                            </div>
                            <div className="actions">
                              <button
                                type="button"
                                className="btn light small"
                                onClick={() => openEditVehicleModal(c, v)}
                              >
                                Edit
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  className="btn danger small"
                                  onClick={() => {
                                    setVehicles((old) => old.filter((x) => x.id !== v.id));
                                    flash("Vehicle removed.");
                                  }}
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                )}
                <td className="actions">
                  {showVehicles && (
                    <button
                      type="button"
                      className="btn light small"
                      onClick={() => openAddVehicleModal(c)}
                    >
                      + Vehicle
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn outline small"
                    onClick={() => {
                      setEditingCustomer(c);
                      setCustForm({
                        name: c.name || "",
                        phone: c.phone || "",
                        email: c.email || "",
                        address: c.address || "",
                        notes: c.notes || ""
                      });
                    }}
                  >
                    Edit
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      className="btn danger small"
                      onClick={() => {
                        setCustomers((old) => old.filter((x) => x.id !== c.id));
                        flash("Customer removed.");
                      }}
                    >
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            );
          }}
        />
      </section>

      <Modal
        open={Boolean(vehModalCustomer)}
        onClose={() => setVehModalCustomer(null)}
        title={editingVehicle ? "Edit Vehicle" : `Add Vehicle for ${vehModalCustomer?.name || ""}`}
        subtitle="One customer can have multiple registered vehicles."
      >
        <form onSubmit={saveVehicle}>
          <div className="form-grid">
            <Field
              label="Registration Number *"
              value={vehForm.reg}
              onChange={(v) => setVehForm({ ...vehForm, reg: v })}
              placeholder="e.g. LEA-2024"
            />
            <Field
              label="Vehicle Make"
              value={vehForm.make}
              onChange={(v) => setVehForm({ ...vehForm, make: v })}
              placeholder="e.g. Toyota"
            />
            <Field
              label="Vehicle Model"
              value={vehForm.model}
              onChange={(v) => setVehForm({ ...vehForm, model: v })}
              placeholder="e.g. Corolla"
            />
            <SelectField
              label="Vehicle Type"
              value={vehForm.type}
              allowEmpty={false}
              onChange={(v) => setVehForm({ ...vehForm, type: v })}
              options={VEHICLE_TYPES}
            />
            {showMeter && (
              <Field
                label="Meter Reading (km)"
                type="number"
                value={vehForm.mileage}
                onChange={(v) => setVehForm({ ...vehForm, mileage: v })}
              />
            )}
            {showNextOil && (
              <Field
                label="Next Oil Change (km)"
                type="number"
                value={vehForm.next}
                onChange={(v) => setVehForm({ ...vehForm, next: v })}
              />
            )}
          </div>
          <button type="submit" className="btn primary full">
            {editingVehicle ? "Update Vehicle" : "Save Vehicle"}
          </button>
        </form>
      </Modal>
    </>
  );
}
