import {writeJson} from "../src/core/storage.js";
import {EVENT_DESK_KEY} from "../src/data/batteryWorkflow.js";
export function setupInventoryFixture(){
 writeJson(EVENT_DESK_KEY,{name:"Practice",matches:[{id:"q1",label:"Q1"}]});
}
