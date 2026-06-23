import mqtt, { MqttClient } from 'mqtt';

const SERVER_URI = 'ws://broker.hivemq.com:8000/mqtt';
export const TOPIC_CONTROL = 'kocepp/v2/kendali';
export const TOPIC_STATUS = 'kocepp/v2/status';
export const TOPIC_GPS = 'kocepp/v2/gps';

type MessageCallback = (topic: string, message: string) => void;
type ConnectionCallback = () => void;
type ErrorCallback = (error: Error) => void;

class MqttHelper {
  private client: MqttClient | null = null;
  public isConnected: boolean = false;

  public onConnectionSuccessful?: ConnectionCallback;
  public onConnectionFailed?: ErrorCallback;
  public onConnectionLost?: ErrorCallback;
  public onDisconnected?: ConnectionCallback;
  public onMessageReceived?: MessageCallback;

  connect() {
    try {
      const clientId = `Kocepp_RN_App_${Math.random().toString(16).slice(3)}`;
      
      this.client = mqtt.connect(SERVER_URI, {
        clientId,
        clean: true,
        connectTimeout: 10000,
        keepalive: 20,
        reconnectPeriod: 1000,
      });

      this.client.on('connect', () => {
        this.isConnected = true;
        console.log(`Connected to ${SERVER_URI}`);
        this.subscribe(TOPIC_STATUS);
        if (this.onConnectionSuccessful) {
          this.onConnectionSuccessful();
        }
      });

      this.client.on('reconnect', () => {
        console.log('Reconnecting...');
      });

      this.client.on('error', (error) => {
        console.error('MQTT error:', error);
        if (!this.isConnected && this.onConnectionFailed) {
          this.onConnectionFailed(error);
        }
      });

      this.client.on('offline', () => {
        if (this.isConnected) {
          this.isConnected = false;
          console.warn('MQTT Connection lost');
          if (this.onConnectionLost) {
            this.onConnectionLost(new Error('Connection lost'));
          }
        }
      });

      this.client.on('message', (topic, message) => {
        const payload = message.toString();
        console.log(`Message arrived: ${topic} -> ${payload}`);
        if (this.onMessageReceived) {
          this.onMessageReceived(topic, payload);
        }
      });
    } catch (e: any) {
      console.error('Error creating MQTT client', e);
      if (this.onConnectionFailed) {
        this.onConnectionFailed(e);
      }
    }
  }

  disconnect() {
    if (this.client) {
      this.isConnected = false;
      this.client.end(true, () => {
        console.log('Disconnected successfully');
        if (this.onDisconnected) {
          this.onDisconnected();
        }
      });
      this.client = null;
      // Also fire immediately in case end() callback is delayed
      if (this.onDisconnected) {
        this.onDisconnected();
      }
    }
  }

  subscribe(topic: string, qos: 0 | 1 | 2 = 0) {
    if (this.client?.connected) {
      this.client.subscribe(topic, { qos }, (err) => {
        if (err) {
          console.error(`Failed to subscribe to ${topic}`, err);
        } else {
          console.log(`Subscribed to ${topic}`);
        }
      });
    }
  }

  publish(topic: string, msg: string, qos: 0 | 1 | 2 = 0, retained: boolean = false) {
    if (this.client?.connected) {
      this.client.publish(topic, msg, { qos, retain: retained }, (err) => {
        if (err) {
          console.error(`Error publishing to ${topic}`, err);
        } else {
          console.log(`Published to ${topic}: ${msg}`);
        }
      });
    } else {
      console.warn('Cannot publish, MQTT not connected');
    }
  }
}

export const mqttHelper = new MqttHelper();
