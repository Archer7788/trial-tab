"use strict";
const {Schema, model} = require("mongoose");
const {clean, categories} = require("../../dist/js/ledger.js");
const {codes}=require("../../dist/js/currency.js");

const text = {type: String, required: true, trim: true};
const integer = {type: Number, required: true, min: 0, validate: Number.isSafeInteger};
const positive = {...integer, min: 1};
const deleted = {type: Boolean, default: false, required: true};
const date = {
  ...text,
  validate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value;
  },
};

const group = new Schema({
  _id: text, title: text,
  ownerId: {type: String, immutable: true},
  baseCurrency:{type:String,enum:codes,default:"INR",immutable:true},
  importKey: {type: String, immutable: true},
  budgetPaise: {type: Number, min: 1, default: null,
    validate: value => value === null || Number.isSafeInteger(value)},
  startDate: {
    type: String, trim: true, default: null,
    validate: value => value === null || date.validate(value),
  },
  durationDays: {
    type: Number, min: 1, max: 365, default: null,
    validate: value => value === null || Number.isSafeInteger(value),
  },
  version: {...integer, default: 0}, isDeleted: deleted,
});
group.index({ownerId: 1, isDeleted: 1});
group.index({importKey: 1}, {unique: true, partialFilterExpression: {importKey: {$exists: true}}});

// Phase 1 source IDs are stable within a trip.
function scoped(fields) {
  const schema = new Schema({groupId: text, sourceId: text, ...fields});
  schema.index({groupId: 1, sourceId: 1}, {unique: true});
  return schema;
}

const member = scoped({
  accountEmail: String,
  name: {...text, set: clean}, normalizedName: text, displayOrder: integer, isDeleted: deleted,
});
member.index({groupId:1,accountEmail:1},{unique:true,partialFilterExpression:{accountEmail:{$type:"string"}}});
member.index({accountEmail:1,isDeleted:1,groupId:1});
member.pre("validate", function () {
  this.normalizedName = this.name?.toLocaleLowerCase("en-IN");
});
member.index({groupId: 1, normalizedName: 1}, {
  unique: true, partialFilterExpression: {isDeleted: false},
});

const share = new Schema({memberId: text, amountPaise: integer}, {_id: false});
const expenseShare = share.clone();
expenseShare.add({basePaise: integer, extraPaise: integer, weight: {...integer, required:false}});
expenseShare.pre("validate", function () {
  if (this.basePaise + this.extraPaise !== this.amountPaise) {
    this.invalidate("amountPaise", "Share must equal base plus extra.");
  }
});

function matchesTotal(shares, amount) {
  return shares.length > 0 && shares.every(Boolean) &&
    new Set(shares.map(s => s.memberId)).size === shares.length &&
    shares.reduce((sum, s) => sum + s.amountPaise, 0) === amount;
}

const expense = scoped({
  recurringSourceId:String,
  fx:{type:new Schema({
    from:{...text,enum:codes},to:{...text,enum:codes},amountMinor:positive,rate:text,date,
  },{_id:false}),default:undefined},
  description: text, category: {...text, enum: categories}, payerId: text,
  participantIds: {type: [text], required: true},
  splitMethod: {...text, enum: ["Equal", "Custom", "Percentage"]},
  basePaise: integer, surchargePaise: integer, rate: {...integer, default: 0},
  totalPaise: positive, shares: {type: [expenseShare], required: true},
  unverifiedShares: {type: Boolean, default: false}, unknownCreatedAt:{type:Boolean,default:false},
  date, createdAt: {type: Date, default: Date.now, immutable: true}, isDeleted: deleted,
});
expense.pre("validate", function () {
  if (this.basePaise + this.surchargePaise !== this.totalPaise) {
    this.invalidate("totalPaise", "Total must equal base plus surcharge.");
  }
  if (this.unverifiedShares && !this.shares?.length) return;
  if (!this.shares || !this.participantIds || !matchesTotal(this.shares, this.totalPaise) ||
      this.shares.length !== this.participantIds.length ||
      this.shares.some((s, i) => s.memberId !== this.participantIds[i]) ||
      this.shares.reduce((sum, s) => sum + s.basePaise, 0) !== this.basePaise) {
    this.invalidate("shares", "Shares must match the ordered participants and receipt totals.");
  }
});
expense.index({groupId: 1, createdAt: -1});
expense.index({groupId:1,recurringSourceId:1,date:1},{unique:true,partialFilterExpression:{recurringSourceId:{$type:"string"}}});

const subscription=scoped({
  cadence:{...text,enum:["monthly","yearly"]},nextDate:date,
  billingDay:{...positive,max:31},paused:{type:Boolean,default:false},
});

const payment = scoped({
  status:{type:String,enum:["pending","confirmed"],default:"confirmed"},
  receiverEmail:String,
  receivedAt:Date,
  senderId: text, receiverId: {...text, validate(value) { return value !== this.senderId; }},
  amountPaise: positive, date, metadata: Schema.Types.Mixed, isDeleted: deleted,
});
const evidence = new Schema({
  groupId:text,kind:{...text,enum:["expense","payment"]},recordId:text,
  contentType:{...text,enum:["image/png","image/jpeg","image/webp"]},
  bytes:{type:Buffer,required:true,select:false},
});
evidence.index({groupId:1,kind:1,recordId:1},{unique:true});
const refund = scoped({
  expenseId: text, expenseDescription: text, recipientId: text, amountPaise: positive, date,
  metadata:Schema.Types.Mixed, shares: {type: [share], required: true, validate(value) { return matchesTotal(value, this.amountPaise); }},
});
const reversal = scoped({
  kind: {...text, enum: ["payment", "refund"]}, transactionId: text, date, metadata:Schema.Types.Mixed,
});
reversal.index({groupId: 1, kind: 1, transactionId: 1}, {unique: true});

const audit = new Schema({
  collection: text, recordId: text, action: text,
  oldValue: Schema.Types.Mixed, newValue: Schema.Types.Mixed,
  time: {type: Date, default: Date.now},
}, {suppressReservedKeysWarning: true});
function rejectChange() {
  throw new Error("Audit logs are append-only.");
}
audit.pre("save", function () {
  if (!this.isNew) rejectChange();
});
audit.pre(["updateOne", "updateMany", "replaceOne", "findOneAndUpdate", "findOneAndReplace",
  "findOneAndDelete", "deleteMany", "bulkWrite"], rejectChange);
audit.pre("deleteOne", {document: true, query: true}, rejectChange);

const idempotency = new Schema({
  key: {...text, unique: true}, route: text, fingerprint: text,
  response: {type: Schema.Types.Mixed, required: true},
  status: {...integer, min: 100, max: 599},
});

module.exports = {
  Group: model("Group", group), Member: model("Member", member),
  Expense: model("Expense", expense), Payment: model("Payment", payment),
  Refund: model("Refund", refund), Reversal: model("Reversal", reversal),
  Evidence: model("Evidence",evidence), Subscription:model("Subscription",subscription),
  AuditLog: model("AuditLog", audit), IdempotencyKey: model("IdempotencyKey", idempotency),
};
