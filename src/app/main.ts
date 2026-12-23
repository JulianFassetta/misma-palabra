// La fuente va dentro del proyecto (sin CDNs): Archivo variable, con los ejes de peso y ancho.
import '@fontsource-variable/archivo/wdth.css';
import './estilos.css';
import { mount } from 'svelte';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });
