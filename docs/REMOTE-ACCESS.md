# Request to IT: remote access to the Lab Tracker

**From:** Siva (Test Lab lead) · **Date:** 1 Dec 2026

## What we need
Our 8 test-lab engineers need to open the Lab Tracker (our internal web app for daily work logs and
project progress) when they are away from the lab: from home, at a customer site, or on a phone.

## What we are asking for
1. **VPN access** for these 8 people (names below). With it they can reach the Lab Tracker VM.
   - Server: the Lab Tracker VM (`/opt/lab-tracker`, Linux).
   - Port: **TCP 8080** for now; **TCP 443** once HTTPS is set up.
   - Only these ports, only from the VPN address range.
2. **Do not open the app to the public internet.** No port forwarding and no public address.
   Everything goes through the VPN.
3. **An internal HTTPS certificate** for the VM, e.g. `labtracker.<company domain>`, from the company
   certificate authority. The app already supports HTTPS; it only needs the certificate and key files.

Engineers: Priyanga, Dinesh, Raja, Hari, Siva, Raghul, Satheesh, Mithran.

## Why this way
- The app stays invisible from the internet. Only staff on the VPN can even see the sign-in page.
- Nothing extra needs installing on the VM, and the VM does not need internet access.
- Sign-in on the app itself stays as it is: a personal account for each person, scrypt-hashed passwords,
  lock-out after 5 wrong tries, HttpOnly session cookies.

## Questions for IT
- Can VPN users reach internal VMs on a custom port (8080), or only 443?
- Does the VPN work on phones (Android / iPhone) as well as laptops?
- Who issues internal certificates, and how long does it take?
- Is a later move to company (Microsoft / AD) sign-in possible?
