import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MediaInputComponent } from '../shared/media-input/media-input';
import { DataService, Certificate, GalleryItem } from '../services/data.service';

@Component({
  selector: 'app-admin-certificates',
  standalone: true,
  imports: [CommonModule, FormsModule, MediaInputComponent],
  templateUrl: './admin-certificates.html',
  styleUrl: './admin-certificates.css'
})
export class AdminCertificatesComponent implements OnInit {
  private data = inject(DataService);

  certificates: Certificate[] = [];
  activeTab: 'SJ' | 'Sinar' = 'SJ';
  showModal = false;
  isEditing = false;
  deleteConfirmId: number | null = null;

  form: Omit<Certificate, 'id'> & { id?: number } = this.emptyForm();

  ngOnInit(): void {
    this.certificates = this.data.getCertificates();
  }

  get filtered(): Certificate[] {
    return this.certificates.filter(c => c.company === this.activeTab);
  }

  get sjCount(): number { return this.certificates.filter(c => c.company === 'SJ').length; }
  get sinarCount(): number { return this.certificates.filter(c => c.company === 'Sinar').length; }

  private emptyForm(): Omit<Certificate, 'id'> & { id?: number } {
    return { title: '', thumb: '', description: '', gallery: [], company: 'SJ' };
  }

  openAdd(): void {
    this.form = { ...this.emptyForm(), company: this.activeTab };
    this.isEditing = false;
    this.showModal = true;
  }

  openEdit(cert: Certificate): void {
    this.form = { ...cert, gallery: cert.gallery.map(g => ({ ...g })) };
    this.isEditing = true;
    this.showModal = true;
  }

  closeModal(): void { this.showModal = false; }

  addGalleryItem(): void { this.form.gallery.push({ type: 'image', url: '' }); }
  removeGalleryItem(i: number): void { this.form.gallery.splice(i, 1); }

  moveUp(i: number): void {
    if (i === 0) return;
    [this.form.gallery[i - 1], this.form.gallery[i]] = [this.form.gallery[i], this.form.gallery[i - 1]];
  }

  moveDown(i: number): void {
    if (i === this.form.gallery.length - 1) return;
    [this.form.gallery[i], this.form.gallery[i + 1]] = [this.form.gallery[i + 1], this.form.gallery[i]];
  }

  save(): void {
    if (!this.form.title.trim()) return;
    const payload = {
      title: this.form.title.trim(),
      thumb: this.form.thumb.trim(),
      description: this.form.description.trim(),
      gallery: this.form.gallery.filter(g => g.url.trim()),
      company: this.form.company
    };
    if (this.isEditing && this.form.id !== undefined) {
      this.data.updateCertificate({ ...payload, id: this.form.id });
    } else {
      this.data.addCertificate(payload);
    }
    this.certificates = this.data.getCertificates();
    this.closeModal();
  }

  confirmDelete(id: number): void { this.deleteConfirmId = id; }
  cancelDelete(): void { this.deleteConfirmId = null; }

  doDelete(): void {
    if (this.deleteConfirmId !== null) {
      this.data.deleteCertificate(this.deleteConfirmId);
      this.certificates = this.data.getCertificates();
      this.deleteConfirmId = null;
    }
  }
}
