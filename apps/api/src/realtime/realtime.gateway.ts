import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { WsClientEvents, WsServerEvents } from '@tavolo/shared-types';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(RealtimeGateway.name);

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage(WsClientEvents.JOIN_RESTAURANT)
  handleJoinRestaurant(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { restaurantId: string; role: string },
  ) {
    const room = `restaurant:${data.restaurantId}:staff`;
    client.join(room);
    this.logger.log(`Staff ${client.id} (${data.role}) joined ${room}`);
    return { status: 'joined', room };
  }

  @SubscribeMessage(WsClientEvents.JOIN_TABLE)
  handleJoinTable(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { sessionId: string },
  ) {
    const room = `session:${data.sessionId}`;
    client.join(room);
    this.logger.log(`Diner ${client.id} joined ${room}`);
    return { status: 'joined', room };
  }

  /**
   * Broadcasts a new order to all staff and kitchen displays in under 200ms
   */
  broadcastNewOrder(restaurantId: string, orderData: any) {
    const staffRoom = `restaurant:${restaurantId}:staff`;
    this.server.to(staffRoom).emit(WsServerEvents.NEW_ORDER, {
      order: orderData,
      soundAlert: true,
      priority: 'HIGH',
    });

    const sessionRoom = `session:${orderData.sessionId}`;
    this.server.to(sessionRoom).emit(WsServerEvents.ORDER_UPDATED, {
      orderId: orderData.id,
      status: orderData.status,
      updatedAt: new Date().toISOString(),
    });
  }

  /**
   * Broadcasts order status changes (Accepted, Preparing, Ready, Served)
   */
  broadcastOrderStatus(restaurantId: string, sessionId: string, updateData: any) {
    const staffRoom = `restaurant:${restaurantId}:staff`;
    const sessionRoom = `session:${sessionId}`;

    this.server.to(staffRoom).emit(WsServerEvents.ORDER_UPDATED, updateData);
    this.server.to(sessionRoom).emit(WsServerEvents.ORDER_UPDATED, updateData);
  }

  /**
   * Broadcasts Call Waiter and Bill Requests to floor staff
   */
  broadcastServiceRequest(restaurantId: string, requestData: any) {
    const staffRoom = `restaurant:${restaurantId}:staff`;
    this.server.to(staffRoom).emit(WsServerEvents.SERVICE_REQUEST_NEW, {
      request: requestData,
      soundAlert: true,
    });
  }

  /**
   * Broadcasts resolved service request to remove alert across floor staff devices
   */
  broadcastServiceRequestResolved(restaurantId: string, requestId: string) {
    const staffRoom = `restaurant:${restaurantId}:staff`;
    this.server.to(staffRoom).emit(WsServerEvents.SERVICE_REQUEST_RESOLVED, {
      requestId,
    });
  }

  /**
   * Broadcasts instant 86 (item sold out) to all diners currently on the menu
   */
  broadcastItemAvailability(restaurantId: string, menuItemId: string, isAvailable: boolean) {
    this.server.emit(WsServerEvents.ITEM_AVAILABILITY_CHANGED, {
      menuItemId,
      isAvailable,
    });
  }
}
