"use strict";
const {codes}=require("../../dist/js/currency.js");
const {fail}=require("./ledger.cjs");
const cache=new Map();

function currency(code) {
  if(!codes.includes(code)) throw fail(400,"Choose a supported currency.");
  return code;
}

async function quote(from,to,date) {
  currency(from); currency(to);
  const pair=from+"/"+to;
  const previous=cache.get(pair);
  if(!date && previous?.expires>Date.now()) return previous.data;
  try {
    const url="https://api.frankfurter.dev/v2/rate/"+pair+(date ? "?date="+encodeURIComponent(date) : "");
    const response=await fetch(url,{
      signal:AbortSignal.timeout(5000),redirect:"error",
    });
    if(!response.ok) throw Error();
    const value=await response.json();
    const rate=String(value.rate);
    if(value.base!==from || value.quote!==to || !/^\d{4}-\d{2}-\d{2}$/.test(value.date) ||
        !/^\d{1,8}(?:\.\d{1,12})?$/.test(rate) || Number(rate)<=0) throw Error();
    const data={from,to,rate,date:value.date};
    if(!date) cache.set(pair,{data,expires:Date.now()+15*60*1000});
    return data;
  } catch {
    throw fail(503,"Exchange rates are temporarily unavailable. Try again or enter an amount in the trip currency.");
  }
}

async function getQuote(req,res) {
  res.set("Cache-Control","no-store").json({success:true,data:await quote(req.query.from,req.query.to)});
}

module.exports={quote,currency,getQuote};
