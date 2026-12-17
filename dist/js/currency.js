"use strict";
const TrailCurrency=(()=>{
  const codes=["INR","USD","EUR","GBP","SGD","AUD","CAD","CHF","AED","THB","MYR","NZD"];
  function convert(minorUnits,rate) {
    if(!Number.isSafeInteger(minorUnits) || minorUnits<=0 || typeof rate!=="string" || !/^\d{1,8}(?:\.\d{1,12})?$/.test(rate)) {
      throw Error("Enter a valid amount and exchange rate.");
    }
    const [whole,fraction=""]=rate.split(".");
    const scale=10n**BigInt(fraction.length);
    const converted=(BigInt(minorUnits)*BigInt(whole+fraction)+scale/2n)/scale;
    if(converted<=0n || converted>BigInt(Number.MAX_SAFE_INTEGER)) {
      throw Error("The converted amount is outside the supported range.");
    }
    return Number(converted);
  }
  function decimalText(minorUnits) {
    const amount=BigInt(minorUnits);
    return String(amount/100n)+"."+String(amount%100n).padStart(2,"0");
  }
  return {codes,convert,decimalText};
})();
if(typeof module!=="undefined" && module.exports) module.exports=TrailCurrency;
