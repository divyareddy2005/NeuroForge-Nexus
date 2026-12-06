import 'zone.js';
import { provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { AppComponent } from './app';
import { auth } from './auth';

// Let anonymous visitors see the public homepage. Keycloak still handles passwords.
auth.init({
  onLoad: 'check-sso',
  pkceMethod: 'S256',
  checkLoginIframe: false,
  silentCheckSsoRedirectUri: window.location.origin + '/silent-check-sso.html',
  silentCheckSsoFallback: false
})
  .then(() => bootstrapApplication(AppComponent, { providers: [provideHttpClient(), provideZoneChangeDetection()] }))
  .catch(error => { console.error('Keycloak could not start', error); document.body.innerText = 'Cannot connect to Keycloak. Check Docker at http://localhost:8180'; });
