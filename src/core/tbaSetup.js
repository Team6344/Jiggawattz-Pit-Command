// SPDX-License-Identifier: GPL-3.0-only
// Credential and event selection stay local; neither is included in pit records.
import {readJson,writeJson,writeString} from "./storage.js";
import {tbaEventKey} from "../data/scoutingTba.js";
export const TBA_SELECTION="jiggagrid.tbaSelection.v1";
export function normalizeTbaCode(value) {
  const code=typeof value==="string"?value.trim().toLowerCase():"";
  return /^\d{4}[a-z0-9]{1,26}$/.test(code)?code:"";
}
export function parseTbaReadKey(value){
  const key=typeof value==="string"?value.trim():"";
  // eslint-disable-next-line no-control-regex -- deliberately reject control characters in user input.
  if(!key||key.length>256||/[\s\u0000-\u001f\u007f]/.test(key))throw Error("Choose a text file containing only a valid TBA read key.");
  return key;
}
export async function readTbaKeyFile(file) {
  if(!file||file.size>2048||!file.name.toLowerCase().endsWith(".txt"))throw Error("Choose a .txt file containing only the TBA read key (2 KB maximum).");
  return parseTbaReadKey(await file.text());
}
export function selectedTbaCode(desk) {
  const inferred=tbaEventKey(desk);
  if(inferred)return inferred;
  const saved=readJson(TBA_SELECTION,null);
  const code=normalizeTbaCode(saved?.code);
  if(saved?.name!==desk?.name||!code)return "";
  // Never use a separately saved selection to override conflicting TBA IDs.
  const foreign=(desk.matches||[]).some(m=>/^\d{4}[a-z0-9]+_/i.test(m.id)&&!m.id.toLowerCase().startsWith(code+"_"));
  const nameCode=normalizeTbaCode(desk?.name);
  return foreign||(nameCode&&nameCode!==code)?"":code;
}
export function saveTbaCode(desk,value){
  const code=normalizeTbaCode(value);
  if(!code||!desk?.name)return false;
  const inferred=tbaEventKey(desk);
  if(desk.matches?.length&&inferred&&inferred!==code)return false;
  if((desk.matches||[]).some(m=>/^\d{4}[a-z0-9]+_/i.test(m.id)&&!m.id.toLowerCase().startsWith(code+"_")))return false;
  const explicit=normalizeTbaCode(desk.name);
  if(explicit&&explicit!==code)return false;
  return writeJson(TBA_SELECTION,{name:desk.name,code});
}
export function saveLocalTbaReadKey(config,value){
  const key=parseTbaReadKey(value);
  if(!writeString("tbaapikey",key))throw Error("Could not save the local read key.");
  config.tbaapikey=key;
  return true;
}
