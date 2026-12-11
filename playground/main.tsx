import "../src/style.css";
import "./playground.css";
import { cc } from "sinwan/component";
import { mount } from "sinwan/renderer";
import { App } from "./app";

const root = document.getElementById("root");
if (root) mount(cc(() => <App />), root);
