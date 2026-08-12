import { Router, Request, Response } from 'express';
import { PlanningService, ValidationError } from '../services/planningService';


//  Modul Pengontrol Rute (Route Controller) untuk entitas Planning.
//  Bertanggung jawab untuk memetakan permintaan HTTP (HTTP Requests) 
//  menuju lapisan layanan (Service Layer) dan mengelola respons HTTP (HTTP Responses).
//  Pemisahan ini memastikan lapisan bisnis (Business Logic) tidak bergantung pada lapisan transport.
//  Referensi Dokumentasi API: https://expressjs.com/en/guide/routing.html

export function planningRoutes(service: PlanningService): Router {
  const router = Router();

  
  //  POST /plannings
  //  Endpoint untuk membuat dan memproses data rencana (planning) baru. 
  //  Catatan Arsitektur (Case 2): 
  //  Endpoint ini mengimplementasikan konsep idempotensi. Apabila klien 
  //  mengirimkan RequestCode yang sudah pernah diproses, sistem tidak akan 
  //  menduplikasi data, melainkan mengembalikan hasil dari transaksi sebelumnya 
  //  (isReplay = true) dengan kode status HTTP 200 (OK), alih-alih 201 (Created).
  
  router.post('/plannings', async (req: Request, res: Response) => {
    try {
      // Mendelegasikan beban kerja (payload) ke Service Layer
      const { record, isReplay } = await service.processPlanning(req.body ?? {});
      
      res.status(isReplay ? 200 : 201).json({
        replay: isReplay,
        data: record,
      });
    } catch (err) {
      // Penanganan eksepsi khusus untuk validasi input (Client Error)
      if (err instanceof ValidationError) {
        return res.status(400).json({ error: err.message });
      }
      
      // Penanganan eksepsi sistem tak terduga (Server Error)
      console.error('Terjadi kesalahan pada sistem saat memproses POST /plannings:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  
  //  GET /plannings
  //  Endpoint untuk mengambil daftar riwayat transaksi (History) secara terpaginasi.
  //  Menggunakan parameter kueri (Query Parameters) untuk mengontrol jumlah data 
  //  yang dikembalikan guna menjaga performa respons API.
   
  router.get('/plannings', async (req: Request, res: Response) => {
    // Normalisasi parameter paginasi dengan nilai bawaan (default fallback)
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 10);
    
    try {
      const { items, total } = await service.getHistory(page, pageSize);
      res.json({ data: items, page, pageSize, total });
    } catch (err) {
      console.error('Terjadi kesalahan pada sistem saat memproses GET /plannings:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  
  //  GET /plannings/:id
  //  Endpoint untuk mengambil detail komprehensif dari sebuah transaksi 
  //  secara spesifik menggunakan pengidentifikasi unik (Path Parameter).

  router.get('/plannings/:id', async (req: Request, res: Response) => {
    try {
      const record = await service.getDetail(req.params.id);
      
      // Penanganan mitigasi apabila sumber daya yang diminta tidak ditemukan
      if (!record) {
        return res.status(404).json({ error: 'Planning not found' });
      }
      
      res.json({ data: record });
    } catch (err) {
      console.error(`Terjadi kesalahan pada sistem saat memproses GET /plannings/${req.params.id}:`, err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}