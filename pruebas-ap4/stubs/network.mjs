export const Network = { async getStatus() { return { connected: true, connectionType: 'wifi' }; }, async addListener() { return { remove: async () => {} }; } };
