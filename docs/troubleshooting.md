# Troubleshooting

| Symptom | What to check |
| --- | --- |
| A site displays an ad or tracker | Check Ordinal's site-protection state and filter availability. Blocking is not guaranteed on every site, including YouTube. |
| AI fails to answer | Verify provider, compatible model, key and quota. Loopback Ollama is local; remote endpoints require HTTPS. |
| Private data appears in ordinary history | Stop using the affected profile and report a potential [security issue](../SECURITY.md) privately. |
| Credential store cannot unlock on Linux | Use an active supported OS keyring. Do not discard or overwrite encrypted profile files. |
| OS refuses a preview installer | Compare its exact release digest and signing status. Do not bypass security warnings; wait for a trusted signed package. |
| Android upgrade fails | Check signing compatibility and back up data before changing previews. |
| Build or smoke fails | Check Node/npm versions, lockfile, OS keyring, display and filter-list connectivity; report the exact failing step. |

See [Support](../SUPPORT.md).
