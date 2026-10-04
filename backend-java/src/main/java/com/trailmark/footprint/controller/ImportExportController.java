package com.trailmark.footprint.controller;

import com.trailmark.footprint.dto.IoDtos.ExportRequest;
import com.trailmark.footprint.dto.IoDtos.ImportRequest;
import com.trailmark.footprint.dto.IoDtos.ImportResult;
import com.trailmark.footprint.security.LoginUser;
import com.trailmark.footprint.service.ImportExportService;
import com.trailmark.footprint.service.ImportExportService.ExportPayload;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 数据导入导出 */
@RestController
@RequestMapping("/api/io")
@RequiredArgsConstructor
public class ImportExportController {

    private final ImportExportService importExportService;

    @PostMapping("/import")
    public ImportResult importData(@AuthenticationPrincipal LoginUser user,
                                   @RequestBody ImportRequest request) {
        return importExportService.importData(
                user.id(),
                request.format(),
                request.content(),
                Boolean.TRUE.equals(request.parseToRegions()));
    }

    @PostMapping("/export")
    public ResponseEntity<byte[]> export(@AuthenticationPrincipal LoginUser user,
                                         @RequestBody ExportRequest request) {
        ExportPayload payload = importExportService.export(user.id(), request.format(), request.exportType());
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(payload.mediaType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + payload.filename())
                .body(payload.content());
    }
}
