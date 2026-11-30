import { createHandler } from "../workout-recommendation/handler.js";
import * as spec from "./spec.js";
Deno.serve(createHandler({ getEnv: (name) => Deno.env.get(name), spec }));
