export function buildWhatsAppInviteText({
  poolName,
  inviteCode,
  joinDeadline,
  url,
}: {
  poolName: string;
  inviteCode: string;
  joinDeadline: string;
  url: string;
}): string {
  const deadlineDate = new Date(joinDeadline);
  const deadlineFormatted = Number.isNaN(deadlineDate.getTime())
    ? joinDeadline
    : new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(deadlineDate);

  return [
    `🏈 Bora participar do bolão *${poolName}*!`,
    ``,
    `🔗 Entre pelo link: ${url}`,
    `🎟️ Código: *${inviteCode}*`,
    `⏰ Prazo limite de entrada: ${deadlineFormatted}`,
    ``,
    `Peça a senha do bolão aqui no grupo e mande seus palpites antes do kickoff!`,
  ].join('\n');
}

export function getWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
