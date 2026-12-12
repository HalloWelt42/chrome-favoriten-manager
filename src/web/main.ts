import '../styles/base.css';
import { mount } from 'svelte';
import WebApp from './WebApp.svelte';

mount(WebApp, { target: document.getElementById('app')! });
