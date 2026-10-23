import { SANDBOX_USER, SSH_HOST_KEY_PATH, SSHD_PORT } from "./config.ts";

/** Key based login for the workspace user only, on loopback only. */
export const SSHD_CONFIG = `# Coding Assessment workspace: SSH for desktop editors, reached through the WebSocket bridge.
Port ${SSHD_PORT}
ListenAddress 127.0.0.1
HostKey ${SSH_HOST_KEY_PATH}
AllowUsers ${SANDBOX_USER}
PermitRootLogin no
PubkeyAuthentication yes
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitEmptyPasswords no
AuthenticationMethods publickey
# PAM: the image's user has no password (locked), which only PAM's account check accepts for key logins.
UsePAM yes
AllowTcpForwarding local
AllowAgentForwarding no
AllowStreamLocalForwarding no
GatewayPorts no
X11Forwarding no
PermitTunnel no
PrintMotd no
ClientAliveInterval 30
ClientAliveCountMax 4
Subsystem sftp /usr/lib/openssh/sftp-server
`;
