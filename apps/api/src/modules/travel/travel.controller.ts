import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  createTravelExpenseSchema,
  createTravelItineraryItemSchema,
  createTravelSettlementSchema,
  createTravelTripSchema,
  updateTravelExpenseSchema,
  updateTravelItineraryItemSchema,
  updateTravelTripSchema,
  type CreateTravelExpenseInput,
  type CreateTravelItineraryItemInput,
  type CreateTravelSettlementInput,
  type CreateTravelTripInput,
  type UpdateTravelExpenseInput,
  type UpdateTravelItineraryItemInput,
  type UpdateTravelTripInput,
} from '@fintrack/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { TravelService } from './travel.service';

@ApiTags('Travel Budget')
@ApiBearerAuth()
@Controller('travel')
export class TravelController {
  constructor(private readonly travelService: TravelService) {}

  @Get('trips')
  @ApiOperation({ summary: 'Daftar seluruh perjalanan beserta analitik anggaran' })
  findAllTrips(@CurrentUser('id') userId: string) {
    return this.travelService.findAllTrips(userId);
  }

  @Post('trips')
  @ApiOperation({ summary: 'Buat rencana/anggaran perjalanan baru' })
  createTrip(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(createTravelTripSchema)) body: CreateTravelTripInput,
  ) {
    return this.travelService.createTrip(userId, body);
  }

  @Get('trips/:id')
  @ApiOperation({ summary: 'Detail lengkap satu perjalanan beserta pengeluaran, itinerary, & split' })
  findOneTrip(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.travelService.findOneTrip(userId, id);
  }

  @Patch('trips/:id')
  @ApiOperation({ summary: 'Perbarui informasi & anggaran perjalanan' })
  updateTrip(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateTravelTripSchema)) body: UpdateTravelTripInput,
  ) {
    return this.travelService.updateTrip(userId, id, body);
  }

  @Delete('trips/:id')
  @ApiOperation({ summary: 'Hapus perjalanan' })
  deleteTrip(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.travelService.deleteTrip(userId, id);
  }

  @Post('trips/:id/expenses')
  @ApiOperation({ summary: 'Tambah pengeluaran travel (multi-currency, spread, pocket, & split)' })
  addExpense(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) tripId: string,
    @Body(new ZodValidationPipe(createTravelExpenseSchema)) body: CreateTravelExpenseInput,
  ) {
    return this.travelService.addExpense(userId, tripId, body);
  }

  @Patch('trips/:id/expenses/:expenseId')
  @ApiOperation({ summary: 'Ubah pengeluaran travel' })
  updateExpense(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) tripId: string,
    @Param('expenseId', ParseUUIDPipe) expenseId: string,
    @Body(new ZodValidationPipe(updateTravelExpenseSchema)) body: UpdateTravelExpenseInput,
  ) {
    return this.travelService.updateExpense(userId, tripId, expenseId, body);
  }

  @Delete('trips/:id/expenses/:expenseId')
  @ApiOperation({ summary: 'Hapus pengeluaran travel' })
  deleteExpense(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) tripId: string,
    @Param('expenseId', ParseUUIDPipe) expenseId: string,
  ) {
    return this.travelService.deleteExpense(userId, tripId, expenseId);
  }

  @Post('trips/:id/itinerary')
  @ApiOperation({ summary: 'Tambah rencana biaya itinerary harian (Planned vs Actual)' })
  addItineraryItem(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) tripId: string,
    @Body(new ZodValidationPipe(createTravelItineraryItemSchema))
    body: CreateTravelItineraryItemInput,
  ) {
    return this.travelService.addItineraryItem(userId, tripId, body);
  }

  @Patch('trips/:id/itinerary/:itemId')
  @ApiOperation({ summary: 'Ubah item rencana biaya itinerary' })
  updateItineraryItem(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) tripId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body(new ZodValidationPipe(updateTravelItineraryItemSchema))
    body: UpdateTravelItineraryItemInput,
  ) {
    return this.travelService.updateItineraryItem(userId, tripId, itemId, body);
  }

  @Delete('trips/:id/itinerary/:itemId')
  @ApiOperation({ summary: 'Hapus item rencana biaya itinerary' })
  deleteItineraryItem(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) tripId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ) {
    return this.travelService.deleteItineraryItem(userId, tripId, itemId);
  }

  @Post('trips/:id/settlements')
  @ApiOperation({ summary: 'Catat pelunasan utang patungan perjalanan' })
  addSettlement(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) tripId: string,
    @Body(new ZodValidationPipe(createTravelSettlementSchema)) body: CreateTravelSettlementInput,
  ) {
    return this.travelService.addSettlement(userId, tripId, body);
  }

  @Delete('trips/:id/settlements/:settlementId')
  @ApiOperation({ summary: 'Hapus catatan pelunasan' })
  deleteSettlement(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) tripId: string,
    @Param('settlementId', ParseUUIDPipe) settlementId: string,
  ) {
    return this.travelService.deleteSettlement(userId, tripId, settlementId);
  }

  @Get('trips/:id/export/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @ApiOperation({ summary: 'Ekspor seluruh pengeluaran perjalanan ke format CSV' })
  async exportCsv(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) tripId: string,
    @Res() res: Response,
  ) {
    const { fileName, csv } = await this.travelService.exportTripCsv(userId, tripId);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(`\uFEFF${csv}`);
  }
}
