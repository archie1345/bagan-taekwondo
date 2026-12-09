# #0001 The Node dev launcher reports exit null when a setup command cannot spawn, hiding the operating system error.

- 2026-12-09T10:45:40Z `issue`: The Node dev launcher reports exit null when a setup command cannot spawn, hiding the operating system error. [scripts/dev.mjs:68]
- 2026-12-09T10:46:42Z `attempt`: Setup commands now print the spawn error, signal, or exit status. The PowerShell launcher propagates the shared setup result; verification is pending. (partial)
- 2026-12-09T10:47:33Z `fix`: sh scripts/test-dev-setup.sh passes with a missing Docker executable and with a simulated build failure. It checks the diagnostic, exit status, and that migrations stop.
